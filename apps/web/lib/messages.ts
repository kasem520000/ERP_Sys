/**
 * Pure presentation helpers shared by server pages and client forms:
 * message templates, error-code localization, status localization,
 * bilingual (EN/AR) name selection and date formatting.
 */
import { isRecord, type ApiErrorBody } from "./api-types";
import type { Dictionary, Locale } from "../i18n/dictionaries";

/** Replaces `{placeholder}` tokens — the only templating the UI needs. */
export function formatMessage(template: string, vars: Record<string, string | number>): string {
  let out = template;
  for (const [key, value] of Object.entries(vars)) {
    out = out.replaceAll(`{${key}}`, String(value));
  }
  return out;
}

/** Generic localized message for an API error (code → dictionary string). */
export function localizedApiError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "NETWORK_ERROR":
      return d.errorsNetwork;
    case "UNAUTHENTICATED":
      return d.errorsUnauthorized;
    case "FORBIDDEN":
      return d.errorsForbidden;
    case "RATE_LIMITED":
      return formatMessage(d.errorsRateLimited, { seconds: retryAfterSeconds ?? 0 });
    case "VALIDATION_ERROR":
      return d.errorsValidation;
    case "NOT_FOUND":
      return d.errorsNotFound;
    default:
      return d.errorsGeneric;
  }
}

/** Login-specific mapping (INVALID_CREDENTIALS / MFA_REQUIRED / lockout). */
export function localizedLoginError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "INVALID_CREDENTIALS":
      return d.loginErrorInvalidCredentials;
    case "MFA_REQUIRED":
      return d.loginErrorMfaRequired;
    case "RATE_LIMITED":
      return formatMessage(d.loginErrorRateLimited, { seconds: retryAfterSeconds ?? 0 });
    case "UNAUTHENTICATED":
      // On the login route a 401 UNAUTHENTICATED means the account is
      // temporarily locked (details.retryAfterSeconds carries the window).
      return formatMessage(d.loginErrorAccountLocked, { seconds: retryAfterSeconds ?? 0 });
    default:
      return d.loginErrorGeneric;
  }
}

/** Invitation-specific mapping (not acceptable: expired / revoked / accepted). */
export function localizedInvitationError(d: Dictionary, error: ApiErrorBody): string {
  switch (error.code) {
    case "NOT_FOUND":
      return d.acceptErrorNotFound;
    case "VALIDATION_ERROR": {
      const reason = reasonOf(error.details);
      if (reason === "expired") {
        return d.acceptErrorExpired;
      }
      if (reason === "revoked") {
        return d.acceptErrorRevoked;
      }
      if (reason === "accepted") {
        return d.acceptErrorAccepted;
      }
      return d.acceptErrorGeneric;
    }
    default:
      return d.acceptErrorGeneric;
  }
}

/**
 * P4-T12a — tenancy/platform error mapping. Known contract codes get a
 * localized message; unknown codes fall back to the API's display-safe
 * `error.message` (ERROR_MODEL §2), then to the generic message.
 */
export function localizedTenancyError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "NETWORK_ERROR":
      return d.errorsNetwork;
    case "UNAUTHENTICATED":
      return d.errorsUnauthorized;
    case "FORBIDDEN":
      return d.errorsForbidden;
    case "RATE_LIMITED":
      return formatMessage(d.errorsRateLimited, { seconds: retryAfterSeconds ?? 0 });
    case "VALIDATION_ERROR":
      return d.errorsValidation;
    case "NOT_FOUND":
      return d.errorsNotFound;
    case "tenancy/email-already-registered":
      return d.registerErrorEmailTaken;
    case "tenancy/invalid-registration-input":
      // The API guarantees this message is display-safe (contract §T4).
      return error.message !== "" ? error.message : d.errorsValidation;
    case "tenancy/branch-code-taken":
      return d.branchesErrorCodeTaken;
    case "tenancy/feature-not-entitled":
      return d.tenancyErrorFeatureNotEntitled;
    case "tenancy/feature-dependencies-missing":
      return formatMessage(d.tenancyErrorDependenciesMissing, {
        keys: missingKeysOf(error.details).join(", ") || "—",
      });
    case "tenancy/manual-grant-expiry-required":
      return d.platformGrantExpiryRequired;
    case "tenancy/unknown-feature-key":
      return d.platformGrantUnknownKey;
    case "tenancy/invalid-setting-value":
      return d.settingsErrorInvalidValue;
    case "tenancy/unknown-setting-key":
      return d.errorsGeneric;
    case "tenancy/support-access-denied":
      return d.supportErrorAccessDenied;
    case "tenancy/support-session-expired":
      return d.supportErrorExpired;
    case "tenancy/support-session-not-active":
      return d.supportErrorNotActive;
    case "tenancy/invalid-tenant-transition":
      return d.platformErrorInvalidTransition;
    case "tenancy/plan-not-found":
      return d.platformErrorPlanNotFound;
    default:
      return error.message !== "" ? error.message : d.errorsGeneric;
  }
}

/** `details.missing` (dependency-closure rejections list the keys). */
export function missingKeysOf(details: unknown): string[] {
  if (isRecord(details) && Array.isArray(details.missing)) {
    return details.missing.filter((key: unknown): key is string => typeof key === "string");
  }
  return [];
}

function reasonOf(details: unknown): string | undefined {
  if (typeof details === "object" && details !== null && "reason" in details) {
    const value = (details as { reason: unknown }).reason;
    if (typeof value === "string") {
      return value;
    }
  }
  return undefined;
}

/** Localizes row statuses; unknown statuses pass through verbatim. */
export function localizedStatus(d: Dictionary, status: string): string {
  switch (status.toUpperCase()) {
    case "ACTIVE":
      return d.statusActive;
    case "PENDING":
    case "INVITED":
      return d.statusPending;
    case "REVOKED":
      return d.statusRevoked;
    case "EXPIRED":
      return d.statusExpired;
    case "ACCEPTED":
      return d.statusAccepted;
    case "SUSPENDED":
      return d.statusSuspended;
    case "CLOSED":
      return d.statusClosed;
    case "TERMINATED":
      return d.statusTerminated;
    case "OFFBOARDED":
      return d.statusOffboarded;
    // 9a-dist: shared master-data statuses (routes/tiers/vans use INACTIVE).
    case "INACTIVE":
      return d.statusInactive;
    // T19-WEB (PHASE-014): subscription lifecycle statuses (SUBSCRIPTION §7).
    case "TRIAL":
      return d.statusTrial;
    case "PAST_DUE":
      return d.statusPastDue;
    case "GRACE_READ_ONLY":
      return d.statusGraceReadOnly;
    default:
      return status;
  }
}

/**
 * T19-WEB (PHASE-014) — subscription/billing error mapping (ERROR_MODEL §2
 * module-scoped codes from apps/api subscription-errors). Known contract
 * codes get a localized message; unknown codes fall back to the generic
 * message (same policy as tenancy/master-data).
 */
export function localizedBillingError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "NETWORK_ERROR":
      return d.errorsNetwork;
    case "UNAUTHENTICATED":
      return d.errorsUnauthorized;
    case "FORBIDDEN":
      return d.errorsForbidden;
    case "RATE_LIMITED":
      return formatMessage(d.errorsRateLimited, { seconds: retryAfterSeconds ?? 0 });
    case "VALIDATION_ERROR":
      return d.errorsValidation;
    case "NOT_FOUND":
      return d.errorsNotFound;
    case "tenancy/downgrade-blocked":
      return d.checkoutErrorDowngradeBlocked;
    case "tenancy/plan-unchanged":
      return d.checkoutErrorPlanUnchanged;
    case "billing/checkout-session-not-found":
      return d.checkoutErrorSessionNotFound;
    case "billing/checkout-session-settled":
      return d.checkoutErrorSessionSettled;
    case "tenancy/subscription-read-only":
      return d.readOnlyError;
    case "tenancy/invalid-subscription-transition":
      return d.checkoutErrorTransition;
    case "billing/manual-payment-not-allowed":
      return d.billingAdminErrorNotOpen;
    case "billing/manual-payment-reason-required":
      return d.billingAdminErrorReasonRequired;
    case "tenancy/limit-exceeded": {
      const details = error.details;
      const limit =
        isRecord(details) && typeof details.limit === "string" ? details.limit : "";
      const usage =
        isRecord(details) && typeof details.usage === "number" ? details.usage : 0;
      const limitValue =
        isRecord(details) && (typeof details.limitValue === "number" || details.limitValue === "unlimited")
          ? String(details.limitValue)
          : "";
      return formatMessage(d.checkoutErrorLimitExceeded, { limit, usage, limitValue });
    }
    default:
      return d.errorsGeneric;
  }
}

/**
 * T19-WEB (PHASE-014) — billing-event type vocabulary (the append-only
 * billing_events trail; SUBSCRIPTION §7–§8 transitions). Unknown types pass
 * through verbatim (stable vocabulary, like sourceType elsewhere).
 */
export function localizedBillingEvent(d: Dictionary, type: string): string {
  switch (type) {
    case "trial.started":
      return d.billingEventTrialStarted;
    case "trial.expired":
      return d.billingEventTrialExpired;
    case "grace.entered":
      return d.billingEventGraceEntered;
    case "dunning.warned":
      return d.billingEventDunningWarned;
    case "plan.change.requested":
      return d.billingEventPlanChangeRequested;
    case "plan.changed":
      return d.billingEventPlanChanged;
    case "downgrade.blocked":
      return d.billingEventDowngradeBlocked;
    case "checkout.created":
      return d.billingEventCheckoutCreated;
    case "manual_payment.recorded":
      return d.billingEventManualPaymentRecorded;
    case "suspension.executed":
      return d.billingEventSuspensionExecuted;
    case "subscription.restored":
      return d.billingEventSubscriptionRestored;
    case "entitlements.changed":
      return d.billingEventEntitlementsChanged;
    default:
      return type;
  }
}

/**
 * P5-T12 — Badge tone for a row status (non-document vocabularies render via
 * `Badge`, which exposes the neutral/primary tones; neutral keeps the text
 * label as the differentiator). ACTIVE-family statuses read as primary.
 */
export function statusTone(status: string): "primary" | "neutral" {
  switch (status.toUpperCase()) {
    case "ACTIVE":
    case "ACCEPTED":
      return "primary";
    default:
      return "neutral";
  }
}

/**
 * P6-T11a — PHASE-006 master-data error mapping (partners + items error
 * registries, ERROR_MODEL module-scoped codes). Known contract codes get a
 * localized message; unknown codes fall back to the API's display-safe
 * `error.message`, then to the generic message (same policy as tenancy).
 */
export function localizedMasterDataError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "NETWORK_ERROR":
      return d.errorsNetwork;
    case "UNAUTHENTICATED":
      return d.errorsUnauthorized;
    case "FORBIDDEN":
      return d.errorsForbidden;
    case "RATE_LIMITED":
      return formatMessage(d.errorsRateLimited, { seconds: retryAfterSeconds ?? 0 });
    case "VALIDATION_ERROR":
      return d.errorsValidation;
    case "NOT_FOUND":
    case "PARTNER_NOT_FOUND":
    case "CREDIT_TERMS_NOT_FOUND":
    case "ITEM_NOT_FOUND":
    case "CATEGORY_NOT_FOUND":
    case "BARCODE_NOT_FOUND":
    case "UOM_NOT_FOUND":
    case "PRICE_LIST_NOT_FOUND":
    case "PRICE_LIST_ROW_NOT_FOUND":
    case "IMPORT_JOB_NOT_FOUND":
    case "ATTACHMENT_NOT_FOUND":
    case "ATTACHMENT_OWNER_NOT_FOUND":
      return d.errorsNotFound;
    case "STALE_VERSION":
      return d.commonVersionConflict;
    case "PARTNER_CODE_TAKEN":
      return d.partnerCodeTaken;
    case "ITEM_SKU_TAKEN":
      return d.itemSkuTaken;
    case "BARCODE_TAKEN":
      return d.barcodeTaken;
    case "PARTNER_ARCHIVED":
      return d.partnerArchivedError;
    case "ITEM_ARCHIVED":
      return d.itemArchivedError;
    case "PARTNER_KIND_IMMUTABLE":
      return d.partnerKindImmutable;
    case "OPENING_BALANCE_DUPLICATE":
      return d.obDuplicateError;
    case "OPENING_BALANCE_INVALID":
    case "TRACKING_FLAGS_INVALID":
    case "PRICE_LIST_INVALID":
      return d.errorsValidation;
    case "IMPORT_FILE_INVALID":
      return d.importErrorFileInvalid;
    case "files/upload-rejected":
      return d.attachmentIssueFailed;
    default:
      return error.message !== "" ? error.message : d.errorsGeneric;
  }
}

/** Picks the localized variant of a bilingual name (tenant/role). */
export function localizedName(name: string, nameAr: string | null, locale: Locale): string {
  return locale === "ar" && nameAr !== null && nameAr !== "" ? nameAr : name;
}

/** Medium date+time in the page locale; dashes for missing values. */
export function formatDateTime(iso: string | null | undefined, locale: Locale): string {
  if (iso === null || iso === undefined || iso === "") {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

/**
 * P7-T18 — DOCUMENT_LIFECYCLE status vocabulary for the accounting surfaces
 * (manual journals, ledger entries). Feeds DocumentStatusBadge labels; the
 * component ships the tone mapping, the app ships the translation.
 */
export function localizedDocumentStatus(d: Dictionary, status: string): string {
  switch (status.toUpperCase()) {
    case "DRAFT":
      return d.statusDraft;
    case "PENDING_APPROVAL":
      return d.statusPendingApproval;
    case "APPROVED":
      return d.statusApproved;
    case "POSTED":
      return d.statusPosted;
    case "REVERSED":
      return d.statusReversed;
    case "CANCELLED":
      return d.statusCancelled;
    default:
      return status;
  }
}

/** P7-T18 — fiscal-period states (PERIOD_CLOSING.md state machine). */
export function localizedPeriodStatus(d: Dictionary, status: string): string {
  switch (status.toUpperCase()) {
    case "OPEN":
      return d.accountingStatusOpen;
    case "SOFT_CLOSED":
      return d.accountingStatusSoftClosed;
    case "LOCKED":
      return d.accountingStatusLocked;
    default:
      return status;
  }
}

/** P7-T18 — fiscal-period kinds (REGULAR / OPENING / CLOSING windows). */
export function localizedPeriodKind(d: Dictionary, kind: string): string {
  switch (kind.toUpperCase()) {
    case "REGULAR":
      return d.accountingKindRegular;
    case "OPENING":
      return d.accountingKindOpening;
    case "CLOSING":
      return d.accountingKindClosing;
    default:
      return kind;
  }
}

/**
 * P7-T18 — posting-engine error taxonomy (POSTING_ENGINE.md §error-taxonomy):
 * stable codes → localized messages. Unknown codes fall back to the API's
 * display-safe `error.message` (same policy as the master-data mapper).
 */
export function localizedAccountingError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "NETWORK_ERROR":
      return d.errorsNetwork;
    case "UNAUTHENTICATED":
      return d.errorsUnauthorized;
    case "FORBIDDEN":
      return d.errorsForbidden;
    case "RATE_LIMITED":
      return formatMessage(d.errorsRateLimited, { seconds: retryAfterSeconds ?? 0 });
    case "ENTRY_NOT_BALANCED":
      return d.accountingErrEntryNotBalanced;
    case "PERIOD_LOCKED":
      return d.accountingErrPeriodLocked;
    case "PERIOD_NOT_FOUND":
    case "FISCAL_YEAR_NOT_FOUND":
    case "ACCOUNT_NOT_FOUND":
    case "GL_ACCOUNT_NOT_FOUND":
    case "JOURNAL_DRAFT_NOT_FOUND":
    case "RECURRING_JOURNAL_NOT_FOUND":
      return d.errorsNotFound;
    case "ACCOUNT_NOT_POSTABLE":
    case "ACCOUNT_ARCHIVED":
      return d.accountingErrAccountNotPostable;
    case "PURPOSE_NOT_MAPPED":
      return d.accountingErrPurposeNotMapped;
    case "MISSING_PARTNER_ON_CONTROL":
      return d.accountingErrMissingPartner;
    case "MISSING_FX_RATE":
    case "EXCHANGE_RATE_INVALID":
      return d.accountingErrMissingFxRate;
    case "ALREADY_POSTED":
      return d.accountingErrAlreadyPosted;
    case "ALREADY_REVERSED":
      return d.accountingErrAlreadyReversed;
    case "APPROVAL_LIMIT_EXCEEDED":
      return d.accountingErrApprovalLimit;
    case "SELF_APPROVAL_BLOCKED":
      return d.accountingErrSelfApproval;
    case "IMMUTABLE_DOCUMENT":
      return d.accountingErrImmutable;
    case "JOURNAL_STATE_ERROR":
    case "PERIOD_STATE_ERROR":
    case "APPROVALS_PENDING":
      return d.accountingErrState;
    // -- PHASE-019 (T50): the projects dimension (T44's typed codes).
    case "PROJECT_NOT_FOUND":
      return d.errorsNotFound;
    case "PROJECT_CODE_TAKEN":
      return d.accountingProjectErrCodeTaken;
    case "PROJECT_CLOSED":
      return d.accountingErrState;
    // -- PHASE-053 (W-63 — T-12's web half): the closing checklist's
    // typed codes (the 404s ride the A7-parity errorsNotFound class).
    case "CLOSING_CHECKLIST_NOT_FOUND":
    case "CLOSING_CHECKLIST_ITEM_NOT_FOUND":
    case "CLOSING_GROUP_NOT_FOUND":
      return d.errorsNotFound;
    case "CLOSING_CHECKLIST_STATE":
    case "CLOSING_ITEM_STATE":
      return d.accountingErrClosingState;
    case "CLOSING_VERIFICATION_REFUSED":
      return d.accountingErrClosingVerify;
    case "CLOSING_WAIVE_REASON_REQUIRED":
      return d.accountingErrClosingWaiveReason;
    // -- PHASE-053 (W-63 — T-13): the dimensions admin's typed codes
    // (the register's own refusals — every code names its law).
    case "DIMENSION_DEFINITION_NOT_FOUND":
      return d.errorsNotFound;
    // -- PHASE-053 (W-63 — T-13): the netting board's typed codes (the
    // G-69 family — the pairing/over-application refusals + the
    // lifecycle conflicts; the 404s ride the A7-parity class).
    case "NETTING_NOT_FOUND":
      return d.errorsNotFound;
    case "NETTING_STATE_INVALID":
    case "NETTING_PERIOD_CLOSED":
      return d.accountingErrState;
    case "NETTING_PARTNER_NOT_DUAL_ROLE":
      return d.accountingErrNettingPartner;
    case "NETTING_PAIRING_INVALID":
    case "NETTING_ITEM_UNKNOWN":
      return d.accountingErrNettingPairing;
    case "NETTING_OVER_APPLICATION":
      return d.accountingErrNettingOverApplication;
    case "NETTING_G69_REFUSED":
      return d.accountingErrNettingG69;
    // -- PHASE-053 (W-63 — T-13): the intercompany board's typed codes
    // (the G-70 family — the pairing refusals + the cross-tenant guards
    // + the trade matching's tolerance law).
    case "IC_VOUCHER_NOT_FOUND":
    case "IC_TRADE_LINK_NOT_FOUND":
    case "SALES_ORDER_NOT_FOUND":
    case "ITEM_NOT_FOUND":
      return d.errorsNotFound;
    case "IC_VOUCHER_STATE_INVALID":
    case "IC_TRADE_STATE_INVALID":
      return d.accountingErrState;
    case "IC_COUNTERPARTY_NOT_GROUPED":
      return d.accountingErrIcCounterparty;
    case "IC_G70_REFUSED":
      return d.accountingErrIcG70;
    case "IC_LEG_CONFLICT":
      return d.accountingErrIcLegConflict;
    case "IC_ITEM_UNMAPPED":
    case "IC_PARTNER_UNMAPPED":
    case "IC_BRANCH_UNMAPPED":
    case "IC_CHARGE_ACCOUNT_UNMAPPED":
      return d.accountingErrIcUnmapped;
    case "IC_MATCH_TOLERANCE_EXCEEDED":
      return d.accountingErrIcTolerance;
    // -- PHASE-053 (W-63 — T-13): the statements board's typed codes
    // (the segment clause resolution's own refusals).
    case "SEGMENT_DIMENSION_UNKNOWN":
    case "SEGMENT_DIMENSION_INACTIVE":
    case "SEGMENT_VALUE_UNKNOWN":
      return d.accountingErrSegmentClause;
    default:
      return error.message !== "" ? error.message : d.errorsGeneric;
  }
}

/**
 * T14-UI (PHASE-008) — treasury error taxonomy (treasury-errors.ts stable
 * codes → ERROR_MODEL §4): every contract code gets a localized message;
 * unknown codes fall back to the API's display-safe `error.message`, then
 * to the generic message (same policy as the accounting mapper).
 */
export function localizedTreasuryError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "NETWORK_ERROR":
      return d.errorsNetwork;
    case "UNAUTHENTICATED":
      return d.errorsUnauthorized;
    case "FORBIDDEN":
      return d.errorsForbidden;
    case "RATE_LIMITED":
      return formatMessage(d.errorsRateLimited, { seconds: retryAfterSeconds ?? 0 });
    case "VALIDATION_ERROR":
      return d.errorsValidation;
    // A7-sensitive not-founds render identically (no existence disclosure).
    case "CASH_ACCOUNT_NOT_FOUND":
    case "RECEIPT_NOT_FOUND":
    case "PAYMENT_NOT_FOUND":
    case "CASH_TRANSFER_NOT_FOUND":
    case "OPEN_ITEM_NOT_FOUND":
    case "EXPENSE_CATEGORY_NOT_FOUND":
    case "EXPENSE_NOT_FOUND":
    case "SHIFT_NOT_FOUND":
    case "STATEMENT_NOT_FOUND":
    case "STATEMENT_LINE_NOT_FOUND":
    case "CASH_MOVEMENT_NOT_FOUND":
      return d.errorsNotFound;
    case "CASH_ACCOUNT_ALREADY_EXISTS":
      return d.treasuryErrAccountExists;
    case "CASH_ACCOUNT_CLOSED":
      return d.treasuryErrAccountClosed;
    case "CASH_ACCOUNT_NOT_CLOSEABLE":
      return d.treasuryErrAccountNotCloseable;
    case "CASH_ACCOUNT_CURRENCY_MISMATCH":
      return d.treasuryErrCurrencyMismatch;
    case "CASH_ACCOUNT_TYPE_INVALID":
      return d.treasuryErrTypeInvalid;
    case "INVALID_AMOUNT":
      return d.treasuryErrInvalidAmount;
    case "TREASURY_DOCUMENT_STATE_INVALID":
      return d.treasuryErrDocState;
    case "MISSING_FX_RATE":
      return d.treasuryErrMissingFxRate;
    case "ALLOCATION_EXCEEDS_DOCUMENT":
      return d.treasuryErrAllocationExceedsDoc;
    case "ALLOCATION_EXCEEDS_OPEN_ITEM":
      return d.treasuryErrAllocationExceedsItem;
    case "OPEN_ITEM_CURRENCY_MISMATCH":
      return d.treasuryErrOpenItemCurrency;
    case "OPEN_ITEM_PARTNER_MISMATCH":
      return d.treasuryErrOpenItemPartner;
    case "OPEN_ITEM_SIDE_INVALID":
      return d.treasuryErrOpenItemSide;
    case "PETTY_CASH_LIMIT_EXCEEDED":
      return d.treasuryErrPettyLimit;
    case "EXPENSE_CATEGORY_CODE_TAKEN":
      return d.treasuryErrCategoryTaken;
    case "EXPENSE_RECEIPT_REQUIRED":
      return d.treasuryErrReceiptRequired;
    case "EXPENSE_APPROVAL_REQUIRED":
      return d.treasuryErrApprovalRequired;
    case "SHIFT_ALREADY_OPEN":
      return d.treasuryErrShiftAlreadyOpen;
    case "SHIFT_SUPERVISOR_REQUIRED":
      return d.treasuryErrSupervisorRequired;
    case "SHIFT_SUPERVISOR_PIN_INVALID":
      return d.treasuryErrSupervisorPin;
    case "SHIFT_REASON_REQUIRED":
      return d.treasuryErrShiftReason;
    case "STATEMENT_TOO_LARGE":
      return d.treasuryErrStatementTooLarge;
    case "STATEMENT_FORMAT_INVALID":
      return d.treasuryErrStatementFormat;
    case "STATEMENT_ALREADY_RECONCILED":
      return d.treasuryErrStatementReconciled;
    case "BANK_REC_PERIOD_LOCKED":
      return d.treasuryErrPeriodLocked;
    case "MOVEMENT_ALREADY_MATCHED":
      return d.treasuryErrMovementMatched;
    // -- PHASE-053 (W-63 — T-14): the forecast/guarantee/vault boards'
    // typed codes (the W-59/W-60 families surfaced for the web plane).
    case "FORECAST_NOT_FOUND":
    case "GUARANTEE_NOT_FOUND":
    case "VAULT_NOT_FOUND":
      return d.errorsNotFound;
    case "FORECAST_INPUT_INVALID":
      return d.treasuryErrForecastInput;
    case "FORECAST_STATE_INVALID":
      return d.treasuryErrForecastState;
    case "GUARANTEE_INPUT_INVALID":
      return d.treasuryErrGuaranteeInput;
    case "GUARANTEE_STATE_INVALID":
      return d.treasuryErrGuaranteeState;
    case "VAULT_INPUT_INVALID":
      return d.treasuryErrVaultInput;
    case "VAULT_STATE_INVALID":
      return d.treasuryErrVaultState;
    default:
      return error.message !== "" ? error.message : d.errorsGeneric;
  }
}

/** T14-UI — cash-account types (CASH / BANK / PETTY). */
export function localizedCashAccountType(d: Dictionary, type: string): string {
  switch (type) {
    case "CASH":
      return d.treasuryAccountTypeCash;
    case "BANK":
      return d.treasuryAccountTypeBank;
    case "PETTY":
      return d.treasuryAccountTypePetty;
    default:
      return type;
  }
}

/** T14-UI — settlement methods (money-in / money-out). */
export function localizedTreasuryMethod(d: Dictionary, method: string): string {
  switch (method) {
    case "CASH":
      return d.treasuryMethodCash;
    case "BANK":
      return d.treasuryMethodBank;
    case "CHEQUE":
      return d.treasuryMethodCheque;
    case "CARD":
      return d.treasuryMethodCard;
    case "TRANSFER":
      return d.treasuryMethodTransfer;
    default:
      return method;
  }
}

/** T14-UI — cashier-shift statuses (OPEN / CLOSED / CANCELLED). */
export function localizedShiftStatus(d: Dictionary, status: string): string {
  switch (status) {
    case "OPEN":
      return d.treasuryShiftStatusOpen;
    case "CLOSED":
      return d.treasuryShiftStatusClosed;
    case "CANCELLED":
      return d.treasuryShiftStatusCancelled;
    default:
      return status;
  }
}

/** T14-UI — bank-statement statuses (IMPORTED / RECONCILED). */
export function localizedStatementStatus(d: Dictionary, status: string): string {
  switch (status) {
    case "IMPORTED":
      return d.treasuryBankRecStatusImported;
    case "RECONCILED":
      return d.treasuryBankRecStatusReconciled;
    default:
      return status;
  }
}

/** T14-UI — statement-line match states (unmatched / matched modes). */
export function localizedMatchMode(d: Dictionary, mode: string | null): string {
  switch (mode) {
    case null:
      return d.treasuryBankRecUnmatched;
    case "AUTO":
      return d.treasuryBankRecMatchAuto;
    case "MANUAL":
      return d.treasuryBankRecMatchManual;
    default:
      return mode;
  }
}

/**
 * T15-UI (PHASE-009) — tax error taxonomy (tax-errors.ts stable codes →
 * ERROR_MODEL §4): every contract code gets a localized message; unknown
 * codes fall back to the API's display-safe `error.message`, then to the
 * generic message (same policy as the treasury mapper).
 */
export function localizedTaxError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "NETWORK_ERROR":
      return d.errorsNetwork;
    case "UNAUTHENTICATED":
      return d.errorsUnauthorized;
    case "FORBIDDEN":
      return d.errorsForbidden;
    case "RATE_LIMITED":
      return formatMessage(d.errorsRateLimited, { seconds: retryAfterSeconds ?? 0 });
    case "VALIDATION_ERROR":
      return d.errorsValidation;
    // A7-sensitive not-founds render identically (no existence disclosure).
    case "TAX_CODE_NOT_FOUND":
    case "VAT_RETURN_NOT_FOUND":
      return d.errorsNotFound;
    case "TAX_CODE_TAKEN":
      return d.taxErrCodeTaken;
    case "TAX_CODE_ARCHIVED":
      return d.taxErrCodeArchived;
    case "TAX_CODE_IN_USE":
      return d.taxErrCodeInUse;
    case "TAX_CODE_STATUS_INVALID":
    case "REGISTRATION_DEREGISTERED_SHAPE_INVALID":
    case "TAX_LINE_INVALID":
    case "PRICING_MODE_INVALID":
    case "CURRENCY_MINOR_UNITS_UNKNOWN":
      return d.errorsValidation;
    case "REGISTRATION_NUMBER_REQUIRED":
    case "REGISTRATION_NUMBER_NOT_ALLOWED":
      return d.taxErrRegistrationNumber;
    case "JURISDICTION_NOT_FOUND":
      return d.taxErrJurisdiction;
    case "NO_RATE_FOR_DATE":
      return d.taxErrNoRateForDate;
    case "VAT_RETURN_WINDOW_TAKEN":
      return d.taxErrWindowTaken;
    case "VAT_RETURN_CROSS_CHECK_FAILED":
      return d.taxErrCrossCheck;
    case "VAT_RETURN_STATE_INVALID":
      return d.taxErrState;
    case "VAT_RETURN_ALREADY_FILED":
      return d.taxErrAlreadyFiled;
    case "PACK_BINDING_INVALID":
      return d.taxErrPackBinding;
    // -- PHASE-054 (W-79 — T-14/T-15): the compliance pack's stable codes --
    // A7-sensitive not-founds render identically (no existence disclosure).
    case "TAX_PROVISION_RUN_NOT_FOUND":
    case "TAX_DECLARATION_NOT_FOUND":
    case "WHT_RULE_NOT_FOUND":
    case "SHARE_MOVEMENT_NOT_FOUND":
      return d.errorsNotFound;
    // THE HONESTY HEADLINES — dedicated sentences, never generic validation.
    case "RATE_UNVERIFIED":
      return d.taxErrRateUnverified;
    case "TAX_DECLARATION_IMMUTABLE":
      return d.taxErrDeclarationImmutable;
    case "WHT_RULE_AMBIGUOUS":
      return d.taxErrWhtAmbiguous;
    case "WHT_ALREADY_DEDUCTED":
      return d.taxErrWhtAlreadyDeducted;
    case "ZATCA_REGIME_UNVERIFIED":
      return d.taxErrZatcaRegimeUnverified;
    case "ETA_REGIME_UNVERIFIED":
      return d.taxErrEtaRegimeUnverified;
    // The state/shape refusals — the typed family, one honest class.
    case "TAX_PROVISION_STATE_INVALID":
    case "TAX_PROVISION_BASE_NEGATIVE":
    case "TAX_PROVISION_NOTHING_TO_POST":
    case "TAX_PROVISION_ADJUSTMENT_INVALID":
    case "TAX_DECLARATION_STATE_INVALID":
    case "ZAKAT_JURISDICTION_INVALID":
    case "CIT_RUN_LINK_INVALID":
    case "EXCISE_POSITION_INVALID":
    case "STAMP_REGISTER_INVALID":
    case "WHT_RULE_INVALID":
    case "WHT_JOURNAL_LINK_INVALID":
    case "TAX_CALENDAR_INVALID":
    case "TAX_OBLIGATION_STATE_INVALID":
    case "TAX_STATEMENT_INVALID":
    case "TP_BANDS_INVALID":
    case "SAFT_EXPORT_INVALID":
    case "SHARE_MOVEMENT_INVALID":
    case "EPS_WEIGHTED_SHARES_INVALID":
    case "EPS_WINDOW_INVALID":
    case "ZATCA_CSID_STATE_INVALID":
    case "ZATCA_SUBMISSION_STATE_INVALID":
    case "UBL_GENERATION_INVALID":
    case "ETA_SUBMISSION_STATE_INVALID":
      return d.errorsValidation;
    default:
      return error.message !== "" ? error.message : d.errorsGeneric;
  }
}

/** T15-UI — tax treatments (TAX_ENGINE §2.1 vocabulary). */
export function localizedTaxTreatment(d: Dictionary, treatment: string): string {
  switch (treatment) {
    case "STANDARD_RATED":
      return d.taxTreatmentStandardRated;
    case "ZERO_RATED":
      return d.taxTreatmentZeroRated;
    case "EXEMPT":
      return d.taxTreatmentExempt;
    case "OUT_OF_SCOPE":
      return d.taxTreatmentOutOfScope;
    case "REVERSE_CHARGE":
      return d.taxTreatmentReverseCharge;
    case "NOT_SUBJECT":
      return d.taxTreatmentNotSubject;
    default:
      return treatment;
  }
}

/** T15-UI — jurisdiction pack VAT statuses (COUNTRY_PACKS §3). */
export function localizedVatStatus(d: Dictionary, vatStatus: string): string {
  switch (vatStatus) {
    case "VAT_IN_FORCE":
      return d.taxPacksVatInForce;
    case "VAT_PLANNED":
      return d.taxPacksVatPlanned;
    case "NO_VAT":
      return d.taxPacksVatNoVat;
    default:
      return vatStatus;
  }
}

/** T15-UI — tax registration statuses (one per jurisdiction). */
export function localizedRegistrationStatus(d: Dictionary, status: string): string {
  switch (status) {
    case "REGISTERED":
      return d.taxRegistrationsRegistered;
    case "NOT_REGISTERED":
      return d.taxRegistrationsNotRegistered;
    case "DEREGISTERED":
      return d.taxRegistrationsDeregistered;
    default:
      return status;
  }
}

/** T15-UI — VAT return statuses (DRAFT / READY / FILED). */
export function localizedVatReturnStatus(d: Dictionary, status: string): string {
  switch (status) {
    case "DRAFT":
      return d.vatReturnDraft;
    case "READY":
      return d.vatReturnReady;
    case "FILED":
      return d.vatReturnFiled;
    default:
      return status;
  }
}

/**
 * T14-UI (PHASE-010) — inventory error taxonomy (inventory-errors.ts stable
 * codes → ERROR_MODEL §4): every contract code gets a localized message;
 * unknown codes fall back to the API's display-safe `error.message`, then
 * to the generic message (same policy as the treasury/tax mappers).
 */
export function localizedInventoryError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "NETWORK_ERROR":
      return d.errorsNetwork;
    case "UNAUTHENTICATED":
      return d.errorsUnauthorized;
    case "FORBIDDEN":
      return d.errorsForbidden;
    case "RATE_LIMITED":
      return formatMessage(d.errorsRateLimited, { seconds: retryAfterSeconds ?? 0 });
    case "VALIDATION_ERROR":
    case "INVALID_QUANTITY":
    case "INVALID_COST":
    case "COSTING_METHOD_INVALID":
      return d.errorsValidation;
    // A7-sensitive not-founds render identically (no existence disclosure).
    case "WAREHOUSE_NOT_FOUND":
    case "ITEM_NOT_FOUND":
    case "BATCH_NOT_FOUND":
    case "SERIAL_NOT_FOUND":
    case "RESERVATION_NOT_FOUND":
    case "STOCK_ADJUSTMENT_NOT_FOUND":
    case "STOCK_COUNT_NOT_FOUND":
    case "STOCK_TRANSFER_NOT_FOUND":
    case "COUNT_LINE_NOT_FOUND":
      return d.errorsNotFound;
    case "WAREHOUSE_CODE_EXISTS":
      return d.inventoryErrWarehouseCodeTaken;
    case "WAREHOUSE_INACTIVE":
      return d.inventoryErrWarehouseInactive;
    case "WAREHOUSE_NOT_DEACTIVATABLE":
      return d.inventoryErrWarehouseNotDeactivatable;
    case "ITEM_NOT_STOCKED":
      return d.inventoryErrItemNotStocked;
    case "INSUFFICIENT_STOCK":
      return d.inventoryErrInsufficientStock;
    case "BATCH_INSUFFICIENT_STOCK":
      return d.inventoryErrBatchInsufficient;
    case "BATCH_REQUIRED":
      return d.inventoryErrBatchRequired;
    case "BATCH_ALREADY_EXISTS":
      return d.inventoryErrBatchTaken;
    case "SERIAL_REQUIRED":
      return d.inventoryErrSerialRequired;
    case "SERIAL_NOT_IN_STOCK":
      return d.inventoryErrSerialNotInStock;
    case "SERIAL_ALREADY_EXISTS":
      return d.inventoryErrSerialTaken;
    case "SERIAL_RETURN_BINDING_INVALID":
      return d.inventoryErrSerialReturnBinding;
    case "STOCK_TRANSFER_STATE_INVALID":
    case "STOCK_ADJUSTMENT_STATE_INVALID":
    case "STOCK_COUNT_STATE_INVALID":
    case "RESERVATION_STATE_INVALID":
      return d.inventoryErrState;
    case "STOCK_TRANSFER_EMPTY":
      return d.inventoryErrTransferEmpty;
    case "STOCK_TRANSFER_SAME_WAREHOUSE":
      return d.inventoryErrTransferSameWarehouse;
    case "COUNT_VARIANCE_TOLERANCE_EXCEEDED":
      return d.inventoryErrCountTolerance;
    case "METHOD_SWITCH_IN_FLIGHT":
      return d.inventoryErrMethodSwitchInFlight;
    case "METHOD_SWITCH_INVALID":
      return d.inventoryErrMethodSwitchInvalid;
    case "METHOD_SWITCH_SAME":
      return d.inventoryErrMethodSwitchSame;
    // PHASE-044: the WMS error family (the typed rejections of the
    // location tree, LPN, putaway, picking, cycle-count, and quarantine
    // surfaces; A7-sensitive not-founds fold into errorsNotFound above).
    case "ZONE_NOT_FOUND":
    case "AISLE_NOT_FOUND":
    case "RACK_NOT_FOUND":
    case "BIN_NOT_FOUND":
    case "BIN_CONTENT_NOT_FOUND":
    case "LPN_NOT_FOUND":
    case "PUTAWAY_RULE_NOT_FOUND":
    case "PUTAWAY_TASK_NOT_FOUND":
    case "PICK_WAVE_NOT_FOUND":
    case "PICK_TASK_NOT_FOUND":
    case "CYCLE_COUNT_SCHEDULE_NOT_FOUND":
    case "CYCLE_COUNT_DOCUMENT_NOT_FOUND":
    case "CYCLE_COUNT_LINE_NOT_FOUND":
      return d.errorsNotFound;
    case "ZONE_CODE_EXISTS":
      return d.wmsErrZoneCodeTaken;
    case "BIN_CODE_EXISTS":
      return d.wmsErrBinCodeTaken;
    case "BIN_BARCODE_EXISTS":
      return d.wmsErrBinBarcodeTaken;
    case "LPN_CODE_EXISTS":
      return d.wmsErrLpnCodeTaken;
    case "LPN_CLOSED":
      return d.wmsErrLpnClosed;
    case "WRONG_BIN_PUTAWAY":
    case "WRONG_BIN_PICK":
      return d.wmsErrWrongBin;
    case "PARTIAL_PICK_NOT_ALLOWED":
      return d.wmsErrPartialPick;
    case "BIN_CONTENT_STATE_INVALID":
      return d.wmsErrBinContentState;
    case "BIN_CONTENTS_SHORT":
      return d.wmsErrBinContentsShort;
    case "PUTAWAY_RULE_INVALID":
      return d.wmsErrRuleInvalid;
    case "PICK_WAVE_STATE_INVALID":
      return d.wmsErrWaveState;
    case "PICK_TASK_STATE_INVALID":
    case "PUTAWAY_TASK_STATE_INVALID":
      return d.wmsErrTaskState;
    case "CYCLE_COUNT_SCHEDULE_STATE_INVALID":
    case "CYCLE_COUNT_DOCUMENT_STATE_INVALID":
      return d.wmsErrCcState;
    case "CYCLE_COUNT_THRESHOLD_EXCEEDED":
      return d.wmsErrCcThreshold;
    case "ABC_THRESHOLD_INVALID":
      return d.wmsErrAbcThreshold;
    default:
      return error.message !== "" ? error.message : d.errorsGeneric;
  }
}

/** T14-UI (PHASE-010) — stock move direction labels. */
export function localizedMoveDirection(d: Dictionary, direction: "IN" | "OUT"): string {
  return direction === "IN" ? d.movesDirectionIn : d.movesDirectionOut;
}

/** T14-UI (PHASE-010) — stock move kind labels (receipt/issue/transfer legs/adjust). */
export function localizedMoveKind(d: Dictionary, kind: string): string {
  switch (kind) {
    case "receipt":
      return d.movesKindReceipt;
    case "issue":
      return d.movesKindIssue;
    case "transfer_in":
      return d.movesKindTransferIn;
    case "transfer_out":
      return d.movesKindTransferOut;
    case "adjust":
      return d.movesKindAdjust;
    default:
      return kind;
  }
}

/** T14-UI (PHASE-010) — movement reason codes (BR-015/DAMAGE/EXPIRED/…). */
export function localizedMoveReason(d: Dictionary, reason: string): string {
  switch (reason) {
    case "DAMAGE":
      return d.movesReasonDamage;
    case "EXPIRED":
      return d.movesReasonExpired;
    case "COUNT_LOSS":
      return d.movesReasonCountLoss;
    case "COUNT_GAIN":
      return d.movesReasonCountGain;
    case "CUSTOMER_RETURN":
      return d.movesReasonCustomerReturn;
    default:
      return d.movesReasonOther;
  }
}

/** PHASE-011 purchasing: localized API errors (matrix §3.3 codes). */
export function localizedPurchasingError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "NETWORK_ERROR":
      return d.errorsNetwork;
    case "UNAUTHENTICATED":
      return d.errorsUnauthorized;
    case "FORBIDDEN":
      return d.errorsForbidden;
    case "RATE_LIMITED":
      return formatMessage(d.errorsRateLimited, { seconds: retryAfterSeconds ?? 0 });
    case "VALIDATION_ERROR":
      return d.errorsValidation;
    // A7-sensitive not-founds render identically (no existence disclosure).
    case "PURCHASE_REQUEST_NOT_FOUND":
    case "PURCHASE_ORDER_NOT_FOUND":
    case "GOODS_RECEIPT_NOT_FOUND":
    case "SUPPLIER_INVOICE_NOT_FOUND":
    case "DEBIT_NOTE_NOT_FOUND":
    case "LANDED_COST_NOT_FOUND":
    case "SUPPLIER_NOT_FOUND":
      return d.errorsNotFound;
    case "PURCHASING_DOCUMENT_STATE":
      return d.purchasingErrState;
    case "DUPLICATE_SUPPLIER_INVOICE":
      return d.purchasingErrDuplicate;
    case "MATCH_OUTCOME_MISSING":
      return d.purchasingErrMatchMissing;
    case "MATCH_EXCEPTION_UNDISPOSED":
      return d.purchasingErrMatchException;
    case "PO_LESS_GRN_FORBIDDEN":
      return d.purchasingErrPoLess;
    case "PO_LESS_REASON_REQUIRED":
      return d.purchasingErrPoLessReason;
    case "GRN_EXCEEDS_PO_LINE":
      return d.purchasingErrOverReceipt;
    case "INVOICE_GRN_ALREADY_CLEARED":
      return d.purchasingErrOverInvoice;
    case "PARTNER_NOT_SUPPLIER":
      return d.purchasingErrNotSupplier;
    case "INVOICE_GRN_SUPPLIER_MISMATCH":
      return d.purchasingErrGrnSupplier;
    case "SELF_APPROVAL_BLOCKED":
      return d.purchasingErrSelfApproval;
    case "REALLOCATION_SOURCE_INVALID":
    case "REALLOCATION_TARGET_INVALID":
    case "REALLOCATION_AMOUNT_INVALID":
      return d.purchasingErrReallocation;
    default:
      return error.message;
  }
}

/** PHASE-011 purchasing: document status → label key mapping. */
export function purchasingStatusLabel(
  d: Dictionary,
  status: string,
): string {
  const map: Record<string, string> = {
    DRAFT: d.statusDraft,
    PENDING_APPROVAL: d.statusPendingApproval,
    APPROVED: d.statusApproved,
    ISSUED: d.statusIssued,
    CLOSED: d.statusClosed,
    POSTED: d.statusPosted,
    REVERSED: d.statusReversed,
    CANCELLED: d.statusCancelled,
    REJECTED: d.statusRejected,
    CONVERTED: d.statusConverted,
  };
  return map[status] ?? status;
}

/** PHASE-011 purchasing: match status → label key mapping. */
export function matchStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    PENDING: d.purchasingMatchOutcomePending,
    MATCHED: d.purchasingMatchOutcomeMatched,
    EXCEPTION: d.purchasingMatchOutcomeException,
    DISPOSITIONED: d.purchasingMatchOutcomeDispositioned,
  };
  return map[status] ?? status;
}

/** PHASE-012 sales: localized API errors (matrix §3.2 codes). */
export function localizedSalesError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    // A7-sensitive not-founds render identically (no existence disclosure).
    case "QUOTATION_NOT_FOUND":
    case "SALES_ORDER_NOT_FOUND":
    case "DELIVERY_NOTE_NOT_FOUND":
    case "SALES_INVOICE_NOT_FOUND":
    case "CREDIT_NOTE_NOT_FOUND":
    case "SALES_REP_NOT_FOUND":
    case "CUSTOMER_NOT_FOUND":
      return d.errorsNotFound;
    case "SALES_DOCUMENT_STATE":
    case "EMPTY_DOCUMENT":
    case "ORDER_LINE_INVALID":
    case "RESERVATION_INVALID":
    case "DELIVERY_LINE_INVALID":
    case "INVOICE_LINE_INVALID":
    case "CREDIT_NOTE_REF_INVALID":
    case "AR_QUERY_INVALID":
    case "PARTNER_NOT_CUSTOMER":
      return d.salesErrState;
    case "QUOTATION_EXPIRED":
      return d.salesErrQuotationExpired;
    case "CREDIT_LIMIT_EXCEEDED":
      return d.salesErrCreditLimit;
    case "RETURN_WINDOW_EXCEEDED":
      return d.salesErrReturnWindow;
    case "PRICE_CHANGED":
      return d.salesErrPriceChanged;
    case "ITEM_INACTIVE":
      return d.salesErrItemInactive;
    case "DELIVERY_ALREADY_INVOICED":
      return d.salesErrDeliveryInvoiced;
    case "CREDIT_NOTE_EXCEEDS_INVOICE":
      return d.salesErrCreditNoteExceeds;
    case "REALLOCATION_SOURCE_INVALID":
    case "REALLOCATION_TARGET_INVALID":
    case "REALLOCATION_AMOUNT_INVALID":
      return d.salesErrReallocation;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** PHASE-012 sales: document status → label key mapping. */
export function salesStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.statusDraft,
    SENT: d.salesStatusSent,
    ACCEPTED: d.statusAccepted,
    REJECTED: d.statusRejected,
    EXPIRED: d.statusExpired,
    PENDING_APPROVAL: d.statusPendingApproval,
    APPROVED: d.statusApproved,
    ISSUED: d.statusIssued,
    CLOSED: d.statusClosed,
    POSTED: d.statusPosted,
    CANCELLED: d.statusCancelled,
    CONVERTED: d.statusConverted,
  };
  return map[status] ?? status;
}

/**
 * PHASE-016 T4/T10 — POS error mapping (pos-errors.ts codes → dictionary).
 * Shift codes reuse the treasury mapping (the POS flow delegates to the
 * treasury shift service); offline-sync conflicts carry their typed reason
 * as the code (SYNC_PROTOCOL §11).
 */
export function localizedPosError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "POS_TERMINAL_CODE_TAKEN":
      return d.posTerminalsErrCodeTaken;
    case "POS_TERMINAL_INACTIVE":
      return d.posCounterErrTerminalInactive;
    case "POS_TERMINAL_DEVICE_BOUND":
    case "POS_TERMINAL_TILL_INVALID":
      return error.message !== "" ? error.message : d.errorsValidation;
    // PHASE-061 (W-201 — T-10): the scale parse's typed refusals at the
    // counter — the corrupt checksum (the operator re-scans) + the
    // unresolvable item code (the operator maps the item's barcode/sku).
    case "POS_SCALE_CHECK_DIGIT":
      return d.posScaleErrCheckDigit;
    case "POS_SCALE_ITEM_UNKNOWN":
      return d.posScaleErrItemUnknown;
    case "POS_SHIFT_OPEN_MISMATCH":
      return d.posShiftErrOpenMismatch;
    case "POS_SHIFT_NOT_ON_TERMINAL":
      return d.posShiftErrNotOnTerminal;
    case "POS_TENDER_INVALID":
      return d.posTenderErrInvalid;
    case "POS_TENDER_OVERFLOW":
      return d.posTenderErrOverflow;
    case "POS_WALK_IN_CUSTOMER_ERROR":
      return error.message !== "" ? error.message : d.errorsGeneric;
    case "POS_DISCOUNT_CEILING_EXCEEDED":
      return d.posCounterErrDiscountCeiling;
    case "POS_TABLE_NOT_FOUND":
    case "POS_CHECK_NOT_FOUND":
    case "POS_TERMINAL_NOT_FOUND":
      return d.errorsNotFound;
    case "POS_CHECK_NOT_OPEN":
      return d.posFloorErrCheckNotOpen;
    case "POS_CHECK_HAS_OPEN_TABLES":
      return d.posFloorErrOpenTables;
    // Offline sync conflicts (typed reasons as codes).
    case "PERIOD_LOCKED":
    case "PRICE_CHANGED":
    case "INSUFFICIENT_STOCK":
    case "CREDIT_LIMIT_EXCEEDED":
    case "VALIDATION_ERROR":
      return localizedPosOfflineReason(d, error.code);
    // Treasury shift codes flow through the shared shift path.
    case "SHIFT_ALREADY_OPEN":
    case "SHIFT_SUPERVISOR_REQUIRED":
    case "SHIFT_SUPERVISOR_PIN_INVALID":
    case "SHIFT_REASON_REQUIRED":
    case "SHIFT_NOT_FOUND":
      return localizedTreasuryError(d, error, retryAfterSeconds);
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** PHASE-016 — POS order types (DINE_IN / TAKEAWAY / DELIVERY / COUNTER). */
export function localizedPosOrderType(d: Dictionary, orderType: string): string {
  switch (orderType) {
    case "DINE_IN":
      return d.posFloorOrderDineIn;
    case "TAKEAWAY":
      return d.posFloorOrderTakeaway;
    case "DELIVERY":
      return d.posFloorOrderDelivery;
    case "COUNTER":
      return d.posFloorOrderCounter;
    default:
      return orderType;
  }
}

/** PHASE-016 — guest-check statuses (OPEN / PAID / CANCELLED). */
export function localizedPosCheckStatus(d: Dictionary, status: string): string {
  switch (status) {
    case "OPEN":
      return d.treasuryShiftStatusOpen;
    case "PAID":
      return d.posFloorCheckPaid;
    case "CANCELLED":
      return d.statusCancelled;
    default:
      return status;
  }
}

/** PHASE-016 T10 — typed offline-sync rejection reasons. */
export function localizedPosOfflineReason(d: Dictionary, reason: string): string {
  switch (reason) {
    case "PERIOD_LOCKED":
      return d.posOfflineReasonPeriodLocked;
    case "PRICE_CHANGED":
      return d.posOfflineReasonPriceChanged;
    case "INSUFFICIENT_STOCK":
      return d.posOfflineReasonInsufficientStock;
    case "CREDIT_LIMIT_EXCEEDED":
      return d.posOfflineReasonCreditLimit;
    case "VALIDATION_ERROR":
      return d.posOfflineReasonValidation;
    default:
      return reason;
  }
}

// -- PHASE-017 T6 (9-a): automotive (job cards + vehicles) ---------------------

/**
 * Job-card status → label (workflow (b): DRAFT → IN_PROGRESS → COMPLETED →
 * INVOICED, CANCELLED aside). Unknown statuses pass through verbatim, the
 * same contract salesStatusLabel keeps.
 */
export function jobCardStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.jcStatusDraft,
    IN_PROGRESS: d.jcStatusInProgress,
    COMPLETED: d.jcStatusCompleted,
    INVOICED: d.jcStatusInvoiced,
    CANCELLED: d.jcStatusCancelled,
  };
  return map[status] ?? status;
}

/**
 * Job-card error mapping (job-card-errors.ts codes → dictionary). The
 * A7-sensitive not-found renders like every other not-found; the untyped
 * zod VALIDATION_ERROR path falls back to the generic validation message.
 */
export function localizedJobCardError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "JOB_CARD_NOT_FOUND":
      return d.errorsNotFound;
    case "JOB_CARD_STATE":
      return d.jcErrState;
    case "JOB_CARD_LINE_INVALID":
      return d.jcErrLineInvalid;
    case "JOB_CARD_NOT_CANCELABLE":
      return d.jcErrNotCancelable;
    case "JOB_CARD_INPUT_INVALID":
      return d.errorsValidation;
    case "sales/job-card-posting-not-configured":
      return d.jcErrPosting;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** Vehicle registry status → label (ACTIVE / ARCHIVED only). */
export function vehicleStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    ACTIVE: d.vehStatusActive,
    ARCHIVED: d.vehStatusArchived,
  };
  return map[status] ?? status;
}

/** Service-history timeline kind → label (job card / invoice / credit note). */
export function vehicleHistoryKindLabel(d: Dictionary, kind: string): string {
  const map: Record<string, string> = {
    JOB_CARD: d.vehHistoryKindJobCard,
    INVOICE: d.vehHistoryKindInvoice,
    CREDIT_NOTE: d.vehHistoryKindCreditNote,
  };
  return map[kind] ?? kind;
}

/** Vehicle registry error mapping (vehicle-errors.ts codes → dictionary). */
export function localizedVehicleError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "VEHICLE_NOT_FOUND":
      return d.errorsNotFound;
    case "VEHICLE_CHASSIS_TAKEN":
      return d.vehErrChassisTaken;
    case "VEHICLE_ARCHIVED":
      return d.vehErrArchived;
    case "VEHICLE_CHASSIS_INVALID":
      return d.vehErrChassisInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// -- PHASE-017 T14 (9a-dist): distribution + commissions ------------------------

/** Route-visit statuses (the visit board: PLANNED → COMPLETED/SKIPPED/MISSED). */
export function localizedVisitStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    PLANNED: d.distVisitPlanned,
    COMPLETED: d.distVisitCompleted,
    SKIPPED: d.distVisitSkipped,
    MISSED: d.distVisitMissed,
  };
  return map[status] ?? status;
}

/** Weekday codes (MON..SUN) → localized short day names. */
export function localizedDayCode(d: Dictionary, day: string): string {
  const map: Record<string, string> = {
    MON: d.distDayMon,
    TUE: d.distDayTue,
    WED: d.distDayWed,
    THU: d.distDayThu,
    FRI: d.distDayFri,
    SAT: d.distDaySat,
    SUN: d.distDaySun,
  };
  return map[day] ?? day;
}

/** Distribution module error mapping (distribution-errors.ts codes → dictionary).
 * The A7-sensitive not-founds render like every other not-found. */
export function localizedDistributionError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "ROUTE_NOT_FOUND":
    case "VISIT_NOT_FOUND":
    case "VAN_NOT_FOUND":
    case "SETTLEMENT_NOT_FOUND":
    case "TIER_NOT_FOUND":
    case "FREE_GOODS_RULE_NOT_FOUND":
      return d.errorsNotFound;
    case "ROUTE_CODE_TAKEN":
      return d.distRoutesErrCodeTaken;
    case "ROUTE_PLANNING_INVALID":
      return d.distRoutesErrPlanning;
    case "VISIT_STATE":
      return d.distErrVisitState;
    case "VISIT_DOCUMENT_NOT_FOUND":
      return d.distErrVisitDocument;
    case "VAN_CODE_TAKEN":
      return d.distErrVanCodeTaken;
    case "VAN_REP_BINDING":
      return d.distErrVanRepBinding;
    case "VAN_LOAD_OUT":
      return d.distErrVanLoadOut;
    case "SETTLEMENT_STATE":
      return d.distErrSettlementState;
    case "SETTLEMENT_VARIANCE_REASON_REQUIRED":
      return d.distErrSettlementVarianceReason;
    case "SETTLEMENT_APPROVAL_REQUIRED":
      return d.distErrSettlementApprovalRequired;
    case "SETTLEMENT_PENDING_DOCUMENTS":
      return d.distErrSettlementPendingDocs;
    case "SETTLEMENT_SELF_APPROVAL":
      return d.distErrSettlementSelfApproval;
    case "SETTLEMENT_DAY_LOCKED":
      return d.distErrSettlementDayLocked;
    case "TIER_CODE_TAKEN":
      return d.distErrTierCodeTaken;
    case "TIER_PRICE_LIST_INVALID":
      return d.distErrTierPriceList;
    case "TIER_INVALID":
      return d.distErrTierInvalid;
    case "FREE_GOODS_RULE_CODE_TAKEN":
    case "FREE_GOODS_RULE_INVALID":
      return d.distFocErrInvalid;
    case "PERIOD_LOCKED":
    case "POSTING_NOT_CONFIGURED":
    case "POSTING_REJECTED":
    case "EXCHANGE_RATE_MISSING":
      return error.message !== "" ? error.message : d.errorsGeneric;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** Rep-settlement statuses (DRAFT → COUNTED → APPROVED → POSTED; CANCELLED aside). */
export function localizedSettlementStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.distSettlementDraft,
    COUNTED: d.distSettlementCounted,
    APPROVED: d.distSettlementApproved,
    POSTED: d.distSettlementPosted,
    CANCELLED: d.distSettlementCancelled,
  };
  return map[status] ?? status;
}

/** Variance direction (BR-021) → label + tone. */
export function localizedVarianceDirection(d: Dictionary, direction: string | null): string {
  switch (direction) {
    case "SHORTAGE":
      return d.distSettlementShortage;
    case "SURPLUS":
      return d.distSettlementSurplus;
    case "NONE":
    case null:
      return d.distSettlementNone;
    default:
      return direction;
  }
}

/** Expected-cash component (rep_settlement_lines.component) → label. */
export function localizedSettlementComponent(d: Dictionary, component: string): string {
  const map: Record<string, string> = {
    OPENING_CASH: d.distComponentOpeningCash,
    CASH_SALE: d.distComponentCashSale,
    COLLECTION: d.distComponentCollection,
    CASH_REFUND: d.distComponentCashRefund,
    REP_EXPENSE: d.distComponentRepExpense,
    VARIANCE: d.distComponentVariance,
    BANK_DEPOSIT: d.distComponentBankDeposit,
  };
  return map[component] ?? component;
}

/** Commission run statuses (DRAFT → POSTED; CANCELLED terminal). */
export function localizedCommissionStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.commissionsStatusDraft,
    POSTED: d.commissionsStatusPosted,
    CANCELLED: d.commissionsStatusCancelled,
  };
  return map[status] ?? status;
}

/** Commission basis (INVOICED / COLLECTED) → label. */
export function localizedCommissionBasis(d: Dictionary, basis: string): string {
  switch (basis) {
    case "INVOICED":
      return d.commissionsBasisInvoiced;
    case "COLLECTED":
      return d.commissionsBasisCollected;
    default:
      return basis;
  }
}

/** Line payout statuses (ACCRUED / PAID). */
export function localizedPayoutStatus(d: Dictionary, payout: string): string {
  switch (payout) {
    case "ACCRUED":
      return d.commissionsPayoutAccrued;
    case "PAID":
      return d.commissionsPayoutPaid;
    default:
      return payout;
  }
}

/** Commissions error mapping (commission-errors.ts codes → dictionary). */
export function localizedCommissionError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "COMMISSION_RUN_NOT_FOUND":
    case "SALES_REP_NOT_FOUND":
      return d.errorsNotFound;
    case "COMMISSION_RUN_STATE":
      return d.commErrRunState;
    case "COMMISSION_RULE_INVALID":
      return d.commErrRuleInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// -- PHASE-018 (T41): manufacturing ------------------------------------------------

/**
 * Manufacturing module error mapping (manufacturing-errors.ts codes →
 * dictionary). Every typed code of the 24-route surface carries its own
 * key; posting-engine codes fall back to the API message; unknown codes
 * fall through to the generic ladder (the localizedDistributionError
 * pattern — each screen calls this directly).
 */
export function localizedManufacturingError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "BOM_NOT_FOUND":
      return d.mfgErrBomNotFound;
    case "BOM_VERSION_CONFLICT":
      return d.mfgErrBomVersionConflict;
    case "BOM_NOT_DRAFT":
      return d.mfgErrBomNotDraft;
    case "BOM_NOT_ACTIVE":
      return d.mfgErrBomNotActive;
    case "BOM_ACTIVE_EXISTS":
      return d.mfgErrBomActiveExists;
    case "BOM_LINE_INVALID":
      return d.mfgErrBomLineInvalid;
    case "BOM_CYCLE":
      return d.mfgErrBomCycle;
    case "BOM_TOO_DEEP":
      return d.mfgErrBomTooDeep;
    case "BOM_ITEM_NOT_STOCK":
      return d.mfgErrBomItemNotStock;
    case "BOM_SELF_REFERENCE":
      return d.mfgErrBomSelfReference;
    case "BOM_YIELD_INVALID":
      return d.mfgErrBomYieldInvalid;
    case "BOM_UOM_MISMATCH":
      return d.mfgErrBomUomMismatch;
    case "BOM_REQUIRED":
      return d.mfgErrBomRequired;
    case "PRODUCTION_ORDER_NOT_FOUND":
      return d.mfgErrOrderNotFound;
    case "PRODUCTION_ORDER_STATE":
      return d.mfgErrOrderState;
    case "PRODUCTION_ORDER_INPUT_INVALID":
      return d.mfgErrOrderInputInvalid;
    case "PRODUCTION_ORDER_ITEM_NOT_STOCK":
      return d.mfgErrOrderItemNotStock;
    case "CONSUMPTION_NOT_PLANNED":
      return d.mfgErrConsumptionNotPlanned;
    case "SCRAP_REASON_REQUIRED":
      return d.mfgErrScrapReasonRequired;
    case "SCRAP_EXCEEDS_WIP":
      return d.mfgErrScrapExceedsWip;
    case "COMPLETE_WITHOUT_CONSUMPTION":
      return d.mfgErrCompleteWithoutConsumption;
    case "PRODUCTION_COST_ROUNDING":
      return d.mfgErrCostRounding;
    case "FG_SHELF_LIFE_REQUIRED":
      return d.mfgErrFgShelfLifeRequired;
    case "ORDER_NOT_CANCELABLE":
      return d.mfgErrOrderNotCancelable;
    case "INSPECTION_NOT_FOUND":
      return d.mfgErrInspectionNotFound;
    case "INSPECTION_TARGET_NOT_FOUND":
      return d.mfgErrInspectionTargetNotFound;
    case "INSPECTION_TARGET_INVALID":
      return d.mfgErrInspectionTargetInvalid;
    case "INSPECTION_INPUT_INVALID":
      return d.mfgErrInspectionInputInvalid;
    case "INSPECTION_DISPOSITION_REQUIRED":
      return d.mfgErrDispositionRequired;
    case "INSPECTION_DISPOSITION_INVALID":
      return d.mfgErrDispositionInvalid;
    case "QC_SCRAP_BATCH_NOT_QUARANTINED":
      return d.mfgErrQcScrapBatchNotQuarantined;
    case "QC_SCRAP_EMPTY_BATCH":
      return d.mfgErrQcScrapEmptyBatch;
    case "GENEALOGY_BATCH_NOT_FOUND":
      return d.mfgErrGenealogyBatchNotFound;
    // -- PHASE-042 (T-10…T-13): routing, work centers & costing -------------
    case "WORK_CENTER_NOT_FOUND":
    case "ROUTING_NOT_FOUND":
    case "OPERATION_NOT_FOUND":
    case "DOWNTIME_RECORD_NOT_FOUND":
    case "REWORK_ORDER_NOT_FOUND":
    case "STANDARD_COST_NOT_FOUND":
      return d.errorsNotFound;
    case "WORK_CENTER_INPUT_INVALID":
    case "ROUTING_OPERATION_INVALID":
    case "DOWNTIME_INPUT_INVALID":
    case "STANDARD_COST_INVALID":
    case "SCAN_CODE_FORMAT":
      return d.errorsValidation;
    case "WORK_CENTER_CODE_CONFLICT":
      return d.mfgErrWcCodeConflict;
    case "WORK_CENTER_IN_USE":
      return d.mfgErrWcInUse;
    case "WORK_CENTER_NOT_ACTIVE":
      return d.mfgErrWcNotActive;
    case "ROUTING_NOT_DRAFT":
      return d.mfgErrRoutingNotDraft;
    case "ROUTING_VERSION_CONFLICT":
    case "ROUTING_ACTIVE_EXISTS":
      return d.mfgErrRoutingVersionConflict;
    case "OPERATION_STATE":
      return d.mfgErrOperationState;
    case "OPERATION_SEQUENCE":
      return d.mfgErrOperationSequence;
    case "OPERATION_SCRAP_REASON_REQUIRED":
      return d.mfgErrScrapReasonRequired;
    case "OPERATION_COST_ROUNDING":
    case "REWORK_COST_ZERO":
      return d.mfgErrCostRounding;
    case "OPERATIONS_INCOMPLETE":
      return d.mfgErrOperationsIncomplete;
    case "APPROVER_NOT_FOUND":
    case "SELF_APPROVAL_BLOCKED":
      return d.mfgErrSkipApprover;
    case "DOWNTIME_ALREADY_CLOSED":
      return d.mfgErrDowntimeClosed;
    case "REWORK_ORDER_STATE":
    case "REWORK_ITEM_MISMATCH":
      return d.mfgErrReworkState;
    case "STANDARD_COST_NOT_DRAFT":
      return d.mfgErrStdNotDraft;
    case "STANDARD_COST_VERSION_CONFLICT":
    case "STANDARD_COST_ACTIVE_EXISTS":
      return d.mfgErrStdVersionConflict;
    case "STANDARD_COST_MISSING":
      return d.mfgErrStdMissing;
    case "STANDARD_REVALUATION_ZERO":
      return d.mfgErrStdRevaluationZero;
    // -- PHASE-043 (T-13/T-14): MRP, MPS, BOR/ATP/tolling/reservations -----
    case "MRP_RUN_INPUT_INVALID":
      return d.mfgErrMrpRunInput;
    case "MRP_SUGGESTION_STATE_INVALID":
      return d.mfgErrMrpState;
    case "MRP_DISMISS_REASON_REQUIRED":
      return d.mfgErrMrpDismissReason;
    case "MRP_CONVERSION_CONFLICT":
      return d.mfgErrMrpConversionConflict;
    case "MRP_CONVERSION_PREREQUISITE":
      return d.mfgErrMrpPrerequisite;
    case "MPS_ENTRY_INVALID":
      return d.mfgErrMpsInvalid;
    case "MPS_FROZEN_FENCE_EDIT":
      return d.mfgErrMpsFrozenFence;
    case "MPS_FROZEN_REASON_REQUIRED":
      return d.mfgErrMpsFrozenReason;
    case "BOM_ALLOCATION_INVALID":
      return d.mfgErrBomAllocation;
    case "BOM_SUBSTITUTION_INVALID":
      return d.mfgErrBomSubstitution;
    case "BOM_OUTPUT_INVALID":
      return d.mfgErrBomOutput;
    case "BOR_INVALID":
      return d.mfgErrBor;
    case "ATP_INPUT_INVALID":
      return d.mfgErrAtp;
    case "TOLLING_STATE_INVALID":
      return d.mfgErrTollingState;
    case "TOLLING_INPUT_INVALID":
      return d.mfgErrTollingInput;
    case "MTO_LINK_INVALID":
      return d.mfgErrMtoLink;
    case "RESERVATION_POLICY_INVALID":
      return d.mfgErrReservationPolicy;
    case "PERIOD_LOCKED":
    case "POSTING_NOT_CONFIGURED":
    case "POSTING_REJECTED":
    case "EXCHANGE_RATE_MISSING":
      return error.message !== "" ? error.message : d.errorsGeneric;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** BOM version statuses (DRAFT → ACTIVE → ARCHIVED). */
export function localizedBomStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.mfgBomStatusDraft,
    ACTIVE: d.mfgBomStatusActive,
    ARCHIVED: d.mfgBomStatusArchived,
  };
  return map[status] ?? status;
}

/** Production-order lifecycle states (MASTER-PLAN §2). */
export function localizedProductionOrderStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.mfgOrderStatusDraft,
    RELEASED: d.mfgOrderStatusReleased,
    IN_PROGRESS: d.mfgOrderStatusInProgress,
    COMPLETED: d.mfgOrderStatusCompleted,
    CANCELLED: d.mfgOrderStatusCancelled,
  };
  return map[status] ?? status;
}

// -- PHASE-042 (T-10…T-13): routing, work centers & costing status vocabularies ----

/** Work-center registry statuses. */
export function localizedWorkCenterStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    ACTIVE: d.mfgWcStatusActive,
    INACTIVE: d.mfgWcStatusInactive,
  };
  return map[status] ?? status;
}

/**
 * Routing + standard-cost version statuses — the exact BOM lifecycle
 * (DRAFT → ACTIVE → ARCHIVED), so the versioned-editor vocabulary is
 * shared verbatim (the one-active-per-item discipline).
 */
export function localizedRoutingStatus(d: Dictionary, status: string): string {
  return localizedBomStatus(d, status);
}

/** The frozen order-operation state machine (PENDING → … → COMPLETED/SKIPPED). */
export function localizedOperationStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    PENDING: d.mfgOpsStatusPending,
    SETUP: d.mfgOpsStatusSetup,
    RUNNING: d.mfgOpsStatusRunning,
    PAUSED: d.mfgOpsStatusPaused,
    COMPLETED: d.mfgOpsStatusCompleted,
    SKIPPED: d.mfgOpsStatusSkipped,
  };
  return map[status] ?? status;
}

/**
 * Rework-order lifecycle states — the production-order vocabulary
 * (DRAFT → RELEASED → IN_PROGRESS → COMPLETED/CANCELLED) reused verbatim:
 * a rework order IS a production order's repair leg.
 */
export function localizedReworkStatus(d: Dictionary, status: string): string {
  return localizedProductionOrderStatus(d, status);
}

/** The nine seeded downtime reason codes (0065 §7 — bilingual labels). */
export function localizedDowntimeReason(d: Dictionary, reasonCode: string): string {
  const map: Record<string, string> = {
    PLAN_SETUP: d.mfgDtReasonPlanSetup,
    BREAKDOWN: d.mfgDtReasonBreakdown,
    MAINTENANCE: d.mfgDtReasonMaintenance,
    MATERIAL_SHORTAGE: d.mfgDtReasonMaterialShortage,
    QUALITY_HOLD: d.mfgDtReasonQualityHold,
    POWER_OUTAGE: d.mfgDtReasonPowerOutage,
    CHANGEOVER: d.mfgDtReasonChangeover,
    OPERATOR_ABSENT: d.mfgDtReasonOperatorAbsent,
    OTHER: d.mfgDtReasonOther,
  };
  return map[reasonCode] ?? reasonCode;
}

/** Standard-cost source (MANUAL draft vs the BOM/routing roll-up). */
export function localizedStandardCostSource(d: Dictionary, source: string): string {
  const map: Record<string, string> = {
    MANUAL: d.mfgScSourceManual,
    ROLLED_UP: d.mfgScSourceRolledUp,
  };
  return map[source] ?? source;
}

/** Inspection results (the §4 gate decision). */
export function localizedInspectionResult(d: Dictionary, result: string): string {
  const map: Record<string, string> = {
    PASS: d.mfgQcResultPass,
    FAIL: d.mfgQcResultFail,
  };
  return map[result] ?? result;
}

/** Inspection dispositions (null = none recorded). */
export function localizedInspectionDisposition(d: Dictionary, disposition: string | null): string {
  switch (disposition) {
    case "ACCEPT":
      return d.mfgQcDispAccept;
    case "SCRAP":
      return d.mfgQcDispScrap;
    case "REWORK":
      return d.mfgQcDispRework;
    case "RETURN_TO_SUPPLIER":
      return d.mfgQcDispReturn;
    case null:
      return d.mfgQcDispNone;
    default:
      return disposition;
  }
}

/** Inspection target types (production orders vs goods receipts). */
export function localizedInspectionTargetType(d: Dictionary, targetType: string): string {
  const map: Record<string, string> = {
    production_order: d.mfgQcTargetProductionOrder,
    goods_receipt: d.mfgQcTargetGoodsReceipt,
  };
  return map[targetType] ?? targetType;
}

/** Batch statuses (the 0026 widening: ACTIVE / QUARANTINED / WRITTEN_OFF). */
export function localizedBatchStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    ACTIVE: d.mfgBatchStatusActive,
    QUARANTINED: d.mfgBatchStatusQuarantined,
    WRITTEN_OFF: d.mfgBatchStatusWrittenOff,
  };
  return map[status] ?? status;
}

/** Genealogy row kinds (the batch_genealogy report vocabulary). */
export function localizedGenealogyKind(d: Dictionary, kind: string): string {
  const map: Record<string, string> = {
    MATERIAL: d.mfgGenealogyKindMaterial,
    PRODUCED: d.mfgGenealogyKindProduced,
    SOLD: d.mfgGenealogyKindSold,
  };
  return map[kind] ?? kind;
}

/** Sales-edge document types (genealogy sales edges ride stock_moves). */
export function localizedSaleDocType(d: Dictionary, docType: string): string {
  const map: Record<string, string> = {
    sales_invoice: d.mfgDocSalesInvoice,
    delivery_note: d.mfgDocDeliveryNote,
  };
  return map[docType] ?? docType;
}

// -- PHASE-019 (T50): crm ----------------------------------------------------------

/**
 * CRM module error mapping (crm-errors.ts codes → dictionary). Every typed
 * code of the 45-route surface carries its own key; posting-engine codes
 * (PERIOD_LOCKED, PROJECT_NOT_FOUND/CLOSED, PURPOSE_NOT_MAPPED, …) fall back
 * to the API message; unknown codes fall through the generic ladder (the
 * localizedManufacturingError pattern — each screen calls this directly,
 * NOT wired into localizedApiError).
 */
export function localizedCrmError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    // -- T45: leads + tasks/activities
    case "LEAD_NOT_FOUND":
      return d.crmErrLeadNotFound;
    case "LEAD_INPUT_INVALID":
      return d.crmErrLeadInputInvalid;
    case "LEAD_CONVERTED":
      return d.crmErrLeadConverted;
    case "LEAD_LOST_REASON_REQUIRED":
      return d.crmErrLeadLostReason;
    case "LEAD_MERGE_TARGET_REQUIRED":
      return d.crmErrLeadMergeTarget;
    case "TASK_NOT_FOUND":
      return d.crmErrTaskNotFound;
    case "TASK_STATE":
      return d.crmErrTaskState;
    case "TASK_INPUT_INVALID":
      return d.crmErrTaskInput;
    case "ACTIVITY_INPUT_INVALID":
      return d.crmErrActivityInput;
    // -- T46: contracts + schedule + advances + time
    case "CONTRACT_NOT_FOUND":
      return d.crmErrContractNotFound;
    case "CONTRACT_STATE":
      return d.crmErrContractState;
    case "CONTRACT_INPUT_INVALID":
      return d.crmErrContractInput;
    case "CONTRACT_TERM_INVALID":
      return d.crmErrContractTerm;
    case "SCHEDULE_ENTRY_NOT_FOUND":
      return d.crmErrScheduleNotFound;
    case "ADVANCE_STATE":
      return d.crmErrAdvanceState;
    case "ADVANCE_INSUFFICIENT_ON_ACCOUNT":
      return d.crmErrAdvanceInsufficient;
    case "TIME_ENTRY_NOT_FOUND":
      return d.crmErrTimeNotFound;
    case "TIME_ENTRY_STATE":
      return d.crmErrTimeState;
    case "TIME_ENTRY_INPUT_INVALID":
      return d.crmErrTimeInput;
    case "TIME_ENTRY_CASE_REQUIRED":
      return d.crmErrTimeCaseRequired;
    case "TIMESHEET_EMPTY":
      return d.crmErrTimesheetEmpty;
    // -- T48: service orders
    case "SERVICE_ORDER_NOT_FOUND":
      return d.crmErrServiceOrderNotFound;
    case "SERVICE_ORDER_STATE":
      return d.crmErrServiceOrderState;
    case "SERVICE_ORDER_INPUT_INVALID":
      return d.crmErrServiceOrderInput;
    case "SERVICE_ORDER_LINE_ERROR":
      return d.crmErrServiceOrderLine;
    case "SERVICE_ORDER_POSTING_NOT_CONFIGURED":
      return d.crmErrServiceOrderPosting;
    // -- the posting-engine / accounting codes the crm surfaces rethrow
    case "PERIOD_LOCKED":
    case "PROJECT_NOT_FOUND":
    case "PROJECT_CLOSED":
    case "PURPOSE_NOT_MAPPED":
    case "POSTING_NOT_CONFIGURED":
    case "POSTING_REJECTED":
    case "EXCHANGE_RATE_MISSING":
    case "PARTNER_NOT_FOUND":
      return error.message !== "" ? error.message : d.errorsGeneric;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** Lead statuses (the §2 pipeline). */
export function localizedLeadStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    NEW: d.crmLeadStatusNew,
    QUALIFIED: d.crmLeadStatusQualified,
    CONVERTED: d.crmLeadStatusConverted,
    LOST: d.crmLeadStatusLost,
  };
  return map[status] ?? status;
}

/** Lead sources (the §2 CHECK vocabulary). */
export function localizedLeadSource(d: Dictionary, source: string): string {
  const map: Record<string, string> = {
    WALK_IN: d.crmLeadSourceWalkIn,
    REFERRAL: d.crmLeadSourceReferral,
    WEBSITE: d.crmLeadSourceWebsite,
    CAMPAIGN: d.crmLeadSourceCampaign,
    CALL: d.crmLeadSourceCall,
    OTHER: d.crmLeadSourceOther,
  };
  return map[source] ?? source;
}

/** Task statuses (OPEN → DONE/CANCELLED; §3). */
export function localizedTaskStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    OPEN: d.crmTaskStatusOpen,
    DONE: d.crmTaskStatusDone,
    CANCELLED: d.crmTaskStatusCancelled,
  };
  return map[status] ?? status;
}

/** Activity kinds (CALL/MEETING/EMAIL/NOTE; §3). */
export function localizedActivityKind(d: Dictionary, kind: string): string {
  const map: Record<string, string> = {
    CALL: d.crmActivityKindCall,
    MEETING: d.crmActivityKindMeeting,
    EMAIL: d.crmActivityKindEmail,
    NOTE: d.crmActivityKindNote,
  };
  return map[kind] ?? kind;
}

/** Task related-anchor types (§3). */
export function localizedRelatedType(d: Dictionary, relatedType: string): string {
  const map: Record<string, string> = {
    LEAD: d.crmTaskRelatedLead,
    PARTNER: d.crmTaskRelatedPartner,
    CONTRACT: d.crmTaskRelatedContract,
    SERVICE_ORDER: d.crmTaskRelatedServiceOrder,
  };
  return map[relatedType] ?? relatedType;
}

/** Contract statuses (DRAFT → ACTIVE/CANCELLED/RENEWED; §4). */
export function localizedContractStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.crmContractStatusDraft,
    ACTIVE: d.crmContractStatusActive,
    CANCELLED: d.crmContractStatusCancelled,
    RENEWED: d.crmContractStatusRenewed,
  };
  return map[status] ?? status;
}

/** Contract fee models (§4). */
export function localizedFeeModel(d: Dictionary, feeModel: string): string {
  const map: Record<string, string> = {
    RETAINER: d.crmFeeModelRetainer,
    MILESTONES: d.crmFeeModelMilestones,
    HOURLY: d.crmFeeModelHourly,
  };
  return map[feeModel] ?? feeModel;
}

/** Schedule entry types (§4 grid vocabulary). */
export function localizedScheduleEntryType(d: Dictionary, entryType: string): string {
  const map: Record<string, string> = {
    RETAINER_PERIOD: d.crmScheduleEntryRetainer,
    MILESTONE: d.crmScheduleEntryMilestone,
    HOURLY_PERIOD: d.crmScheduleEntryHourly,
  };
  return map[entryType] ?? entryType;
}

/** Schedule entry statuses (PLANNED/INVOICED/SKIPPED; §4). */
export function localizedScheduleStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    PLANNED: d.crmScheduleStatusPlanned,
    INVOICED: d.crmScheduleStatusInvoiced,
    SKIPPED: d.crmScheduleStatusSkipped,
  };
  return map[status] ?? status;
}

/** Advance statuses (HELD/RELEASED; §4). */
export function localizedAdvanceStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    HELD: d.crmAdvanceStatusHeld,
    RELEASED: d.crmAdvanceStatusReleased,
  };
  return map[status] ?? status;
}

/** Time-entry statuses (DRAFT/APPROVED/BILLED/VOID; §6). */
export function localizedTimeEntryStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.crmTimeStatusDraft,
    APPROVED: d.crmTimeStatusApproved,
    BILLED: d.crmTimeStatusBilled,
    VOID: d.crmTimeStatusVoid,
  };
  return map[status] ?? status;
}

/** Service-order statuses (the job-card lifecycle; §7). */
export function localizedServiceOrderStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.crmServiceOrderStatusDraft,
    IN_PROGRESS: d.crmServiceOrderStatusInProgress,
    COMPLETED: d.crmServiceOrderStatusCompleted,
    INVOICED: d.crmServiceOrderStatusInvoiced,
    CANCELLED: d.crmServiceOrderStatusCancelled,
  };
  return map[status] ?? status;
}

/** Service-order line statuses (PENDING/RESERVED/ISSUED/INVOICED/VOID; §7). */
export function localizedServiceOrderLineStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    PENDING: d.crmServiceOrderLineStatusPending,
    RESERVED: d.crmServiceOrderLineStatusReserved,
    ISSUED: d.crmServiceOrderLineStatusIssued,
    INVOICED: d.crmServiceOrderLineStatusInvoiced,
    VOID: d.crmServiceOrderLineStatusVoid,
  };
  return map[status] ?? status;
}

/** Project statuses (OPEN/CLOSED — a CLOSED project rejects new stamps; §8). */
export function localizedProjectStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    OPEN: d.accountingProjectStatusOpen,
    CLOSED: d.accountingProjectStatusClosed,
  };
  return map[status] ?? status;
}

// ---------------------------------------------------------------------------
// PHASE-026 (T13-UI) — fixed assets & depreciation vocabulary + the module
// error registry (the manufacturing precedent: known contract codes get a
// localized message; unknown codes fall back to localizedApiError).
// ---------------------------------------------------------------------------

/** Asset register statuses (DATA_DICTIONARY §9 asset_status). */
export function localizedAssetStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    ACTIVE: d.faStatusActive,
    FULLY_DEPRECIATED: d.faStatusFullyDepreciated,
    DISPOSED: d.faStatusDisposed,
    WRITTEN_OFF: d.faStatusWrittenOff,
  };
  return map[status] ?? status;
}

/** Depreciation methods (the §9 enum is exhaustive — three, no more). */
export function localizedDepreciationMethod(d: Dictionary, method: string): string {
  const map: Record<string, string> = {
    STRAIGHT_LINE: d.faMethodSl,
    DECLINING_BALANCE: d.faMethodDb,
    UNITS_OF_PRODUCTION: d.faMethodUop,
  };
  return map[method] ?? method;
}

/** Disposal kinds (SALE/SCRAP — the disposal-kind §9 enum). */
export function localizedDisposalKind(d: Dictionary, kind: string): string {
  const map: Record<string, string> = {
    SALE: d.faDispKindSale,
    SCRAP: d.faDispKindScrap,
  };
  return map[kind] ?? kind;
}

/** Fixed-assets module error mapping (BR-041..044 packs + engine failures). */
export function localizedFixedAssetsError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "ASSET_CATEGORY_NOT_FOUND":
    case "ASSET_NOT_FOUND":
    case "DEPRECIATION_RUN_NOT_FOUND":
    case "ASSET_DISPOSAL_NOT_FOUND":
    case "ASSET_REVALUATION_NOT_FOUND":
      return d.errorsNotFound;
    case "ASSET_CATEGORY_CODE_TAKEN":
      return d.faErrCategoryCodeTaken;
    case "ASSET_CODE_TAKEN":
      return d.faErrAssetCodeTaken;
    case "ASSET_IMMUTABLE_FIELDS":
      return d.faErrAssetImmutable;
    case "PURPOSE_NOT_MAPPED":
      return d.faErrPurposesNotMapped;
    case "INVALID_AMOUNT":
    case "SALVAGE_EXCEEDS_COST":
      return d.faErrInvalidAmount;
    case "UOP_UNITS_REQUIRED":
      return d.faErrUopUnitsRequired;
    case "IMMUTABLE_DOCUMENT":
      return d.faErrImmutableDocument;
    case "RUN_ALREADY_POSTED":
      return d.faErrRunNotDraft;
    case "RUN_PERIOD_DUPLICATE":
      return d.faErrRunDuplicate;
    case "PERIOD_LOCKED":
      return d.faErrPeriodLocked;
    case "NBV_FLOOR_VIOLATION":
      return d.faErrNbvFloor;
    case "DISPOSAL_STATE_INVALID":
      return d.faErrDisposalState;
    case "DISPOSAL_SOD_VIOLATION":
      return d.faErrDisposalSod;
    case "DISPOSAL_PROCEEDS_INVALID":
      return d.faErrDisposalProceeds;
    case "REVALUATION_STATE_INVALID":
      return d.faErrRevalState;
    case "CAPITALIZATION_STATE_INVALID":
      return d.faErrCapitalizeState;
    case "ASSET_DISPOSED_REUSE":
      return d.faErrAssetDisposedReuse;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// ---------------------------------------------------------------------------
// PHASE-027 (wave F) — cheques & notes + installment plans vocabulary and
// the two module error registries (the fixed_assets precedent: known
// contract codes get a localized message; unknown codes fall back to
// localizedApiError).
// ---------------------------------------------------------------------------

/** Note kinds (register §C note_kind enum — two, no more). */
export function localizedNoteKind(d: Dictionary, kind: string): string {
  const map: Record<string, string> = {
    CHEQUE: d.notesKindCheque,
    PROMISSORY_NOTE: d.notesKindPromissoryNote,
  };
  return map[kind] ?? kind;
}

/** Note directions (received = our AR paper; issued = our AP paper). */
export function localizedNoteDirection(d: Dictionary, direction: string): string {
  const map: Record<string, string> = {
    RECEIVED: d.notesDirectionReceived,
    ISSUED: d.notesDirectionIssued,
  };
  return map[direction] ?? direction;
}

/** Note custody statuses (register §C note_status; the BR-047 machine states). */
export function localizedNoteStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    IN_CUSTODY: d.notesStatusInCustody,
    ENDORSED_OUT: d.notesStatusEndorsedOut,
    DEPOSITED: d.notesStatusDeposited,
    COLLECTED: d.notesStatusCollected,
    DISHONORED: d.notesStatusDishonored,
    DISCOUNTED: d.notesStatusDiscounted,
    RETURNED: d.notesStatusReturned,
  };
  return map[status] ?? status;
}

/** Custody event kinds (the note_events vocabulary, RECEIVE..RECLASSIFY). */
export function localizedNoteEvent(d: Dictionary, eventKind: string): string {
  const map: Record<string, string> = {
    RECEIVE: d.notesEventReceive,
    ISSUE: d.notesEventIssue,
    ENDORSE: d.notesEventEndorse,
    DEPOSIT: d.notesEventDeposit,
    COLLECT: d.notesEventCollect,
    DISHONOR: d.notesEventDishonor,
    DISCOUNT: d.notesEventDiscount,
    RETURN: d.notesEventReturn,
    RECLASSIFY: d.notesEventReclassify,
  };
  return map[eventKind] ?? eventKind;
}

/** Notes module error mapping (BR-046/047 + the G-24..G-28 failure pack). */
export function localizedNotesError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "NOTE_NOT_FOUND":
    case "PARTNER_NOT_FOUND":
    case "NOTE_SOURCE_INVALID":
    case "CASH_ACCOUNT_NOT_FOUND":
      return d.errorsNotFound;
    case "ALREADY_POSTED":
      return d.notesErrAlreadyPosted;
    case "INVALID_CUSTODY_TRANSITION":
      return d.notesErrCustodyTransition;
    case "DISHONOR_REASON_REQUIRED":
      return d.notesErrDishonorReason;
    case "NOTE_RATE_MISMATCH":
      return d.notesErrRateMismatch;
    case "NOTE_CURRENCY_MISMATCH":
      return d.notesErrCurrencyMismatch;
    case "NOTE_ACCOUNT_REQUIRED":
      return d.notesErrAccountRequired;
    case "NOTE_ACCOUNT_CURRENCY_MISMATCH":
      return d.notesErrAccountCurrency;
    case "NOTE_FEE_INVALID":
      return d.notesErrFeeInvalid;
    case "NOTE_DISCOUNT_CURRENCY_UNSUPPORTED":
      return d.notesErrDiscountCurrency;
    case "NOTE_FIELDS_IMMUTABLE":
      return d.notesErrFieldsImmutable;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** Plan statuses (NULL status = DRAFT — the wizard's pre-activation state). */
export function localizedInstallmentStatus(d: Dictionary, status: string | null): string {
  if (status === null) {
    return d.instStatusDraft;
  }
  const map: Record<string, string> = {
    ACTIVE: d.instStatusActive,
    CLOSED: d.instStatusClosed,
    DEFAULTED: d.instStatusDefaulted,
  };
  return map[status] ?? status;
}

/** Schedule line statuses (PENDING/DUE/PAID/OVERDUE/WAIVED). */
export function localizedInstallmentLineStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    PENDING: d.instLineStatusPending,
    DUE: d.instLineStatusDue,
    PAID: d.instLineStatusPaid,
    OVERDUE: d.instLineStatusOverdue,
    WAIVED: d.instLineStatusWaived,
  };
  return map[status] ?? status;
}

/** Schedule frequencies (the §9 wizard vocabulary). */
export function localizedInstallmentFrequency(d: Dictionary, frequency: string): string {
  const map: Record<string, string> = {
    WEEKLY: d.instFreqWeekly,
    BIWEEKLY: d.instFreqBiweekly,
    MONTHLY: d.instFreqMonthly,
    QUARTERLY: d.instFreqQuarterly,
  };
  return map[frequency] ?? frequency;
}

/** Plan source types (sales_invoice | service_contract). */
export function localizedInstallmentSource(d: Dictionary, sourceType: string): string {
  const map: Record<string, string> = {
    sales_invoice: d.instSourceSalesInvoice,
    service_contract: d.instSourceServiceContract,
  };
  return map[sourceType] ?? sourceType;
}

/** Installments module error mapping (BR-048/049 failure packs). */
export function localizedInstallmentsError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "PLAN_NOT_FOUND":
    case "LINE_NOT_FOUND":
      return d.errorsNotFound;
    case "PLAN_SOURCE_INVALID":
      return d.instErrSourceInvalid;
    case "PLAN_SOURCE_CURRENCY_UNSUPPORTED":
      return d.instErrSourceCurrency;
    case "PLAN_SOURCE_TAKEN":
      return d.instErrSourceTaken;
    case "SCHEDULE_IMMUTABLE":
      return d.instErrScheduleImmutable;
    case "PLAN_TOTAL_MISMATCH":
      return d.instErrTotalMismatch;
    case "SCHEDULE_INVALID":
      return d.instErrScheduleInvalid;
    case "LATE_FEE_POLICY_INVALID":
      return d.instErrPolicyInvalid;
    case "LATE_FEE_NOT_CHARGEABLE":
      return d.instErrLateFeeNotChargeable;
    case "WAIVE_REASON_REQUIRED":
      return d.instErrWaiveReason;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// ---------------------------------------------------------------------------
// PHASE-028 (budgeting): status/scope label maps + the module error pack.
// ---------------------------------------------------------------------------

/** Budget statuses (the BR-050 machine states; DATA_DICTIONARY §9). */
export function localizedBudgetStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.budgetStatusDraft,
    PENDING_APPROVAL: d.budgetStatusPendingApproval,
    ACTIVE: d.budgetStatusActive,
    REVISED: d.budgetStatusRevised,
    CLOSED: d.budgetStatusClosed,
  };
  return map[status] ?? status;
}

/** Budget scopes (§9 budget_scope enum — a filter, not a fork). */
export function localizedBudgetScope(d: Dictionary, scope: string): string {
  const map: Record<string, string> = {
    ACCOUNTS: d.budgetScopeAccounts,
    COST_CENTERS: d.budgetScopeCostCenters,
    PROJECTS: d.budgetScopeProjects,
    BRANCHES: d.budgetScopeBranches,
  };
  return map[scope] ?? scope;
}

/** Budgeting module error mapping (the BR-050/051 + import failure packs). */
export function localizedBudgetsError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "BUDGET_NOT_FOUND":
    case "FISCAL_YEAR_NOT_FOUND":
    case "ACCOUNT_NOT_FOUND":
    case "COST_CENTER_NOT_FOUND":
    case "PROJECT_NOT_FOUND":
    case "BRANCH_NOT_FOUND":
      return d.errorsNotFound;
    case "BUDGET_STATE_INVALID":
      return d.budgetErrState;
    case "BUDGET_SELF_APPROVAL":
      return d.budgetErrSelfApproval;
    case "IMMUTABLE_DOCUMENT":
      return d.budgetErrImmutable;
    case "BUDGET_NOT_APPROVED":
      return d.budgetErrNotApproved;
    case "BUDGET_ACTIVE_EXISTS":
      return d.budgetErrActiveExists;
    case "BUDGET_PERIOD_MISMATCH":
      return d.budgetErrPeriodMismatch;
    case "BUDGET_SCOPE_DIMENSION":
      return d.budgetErrScopeDimension;
    case "BUDGET_LINE_LIMIT":
      return d.budgetErrLineLimit;
    case "BUDGET_DUPLICATE_LINE":
      return d.budgetErrDuplicateLine;
    case "BUDGET_EXCEEDED":
      return d.budgetErrExceeded;
    case "BUDGET_IMPORT_ROW_LIMIT":
      return d.budgetErrImportRowLimit;
    case "BUDGET_IMPORT_FORMAT":
      return d.budgetErrImportFormat;
    case "BUDGET_IMPORT_ROW":
      return d.budgetErrImportRow;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** PHASE-029: the payroll employee/loan status label map (AR/EN). */
export function localizedPayrollEmployeeStatus(
  d: Dictionary,
  status: "ACTIVE" | "SUSPENDED" | "TERMINATED",
): string {
  if (status === "SUSPENDED") return d.payStatusSuspended;
  if (status === "TERMINATED") return d.payStatusTerminated;
  return d.payStatusActive;
}

/** PHASE-029: the payroll run status label map (AR/EN). */
export function localizedPayrollRunStatus(
  d: Dictionary,
  status: "DRAFT" | "PENDING_APPROVAL" | "POSTED",
): string {
  if (status === "PENDING_APPROVAL") return d.payRunPending;
  if (status === "POSTED") return d.payRunPosted;
  return d.payRunDraft;
}

/** PHASE-029: the payroll loan status label map (AR/EN). */
export function localizedPayrollLoanStatus(
  d: Dictionary,
  status: "ACTIVE" | "CLOSED" | "WRITE_OFF",
): string {
  if (status === "CLOSED") return d.payLoanClosed;
  if (status === "WRITE_OFF") return d.payLoanWriteOffStatus;
  return d.payLoanActive;
}

/** PHASE-029: the payroll loan-line status label map (AR/EN). */
export function localizedPayrollLoanLineStatus(
  d: Dictionary,
  status: "PENDING" | "DEDUCTED" | "WAIVED",
): string {
  if (status === "DEDUCTED") return d.payLoanDeducted;
  if (status === "WAIVED") return d.payLoanWaived;
  return d.payLoanPending;
}

/** PHASE-029: the payroll contract-type label map (AR/EN). */
export function localizedPayrollContract(
  d: Dictionary,
  contract: "FULL_TIME" | "PART_TIME" | "CONTRACTOR",
): string {
  if (contract === "PART_TIME") return d.payContractPartTime;
  if (contract === "CONTRACTOR") return d.payContractContractor;
  return d.payContractFullTime;
}

/** PHASE-029: the payroll typed-error map (the budgeting precedent). */
export function localizedPayrollError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    // PHASE-046 (W-5, D-16): the statutory family's typed 404s join the
    // payroll not-found group (A7 parity — unknown == foreign, never a
    // disclosure).
    case "EMPLOYEE_NOT_FOUND":
    case "SALARY_STRUCTURE_NOT_FOUND":
    case "SALARY_COMPONENT_NOT_FOUND":
    case "PAYROLL_RUN_NOT_FOUND":
    case "EMPLOYEE_LOAN_NOT_FOUND":
    case "EMPLOYEE_LOAN_LINE_NOT_FOUND":
    case "ACCOUNT_NOT_FOUND":
    case "STATUTORY_PROFILE_NOT_FOUND":
    case "PIT_BRACKET_NOT_FOUND":
    case "EOSB_RULE_NOT_FOUND":
    case "EOSB_CALCULATION_NOT_FOUND":
      return d.payErrNotFound;
    case "PAYROLL_STATE_INVALID":
    case "EMPLOYEE_STATE_INVALID":
      return d.payErrStateInvalid;
    case "PAYROLL_RUN_SELF_APPROVAL":
      return d.payErrSelfApproval;
    case "IMMUTABLE_DOCUMENT":
      return d.payErrImmutable;
    case "PAYROLL_RUN_PERIOD_EXISTS":
      return d.payErrRunPeriodExists;
    case "SALARY_STRUCTURE_IN_USE":
      return d.payErrStructureInUse;
    case "SALARY_STRUCTURE_NOT_ACTIVE":
      return d.payErrStructureNotActive;
    case "SALARY_STRUCTURE_CURRENCY":
      return d.payErrStructureCurrency;
    case "EMPLOYEE_STRUCTURE_MISSING":
      return d.payErrEmployeeStructureMissing;
    case "LOAN_DEDUCTION_CAP_EXCEEDED":
      return d.payErrLoanCap;
    case "LOAN_ACCOUNT_UNMAPPED":
      return d.payErrLoanUnmapped;
    case "EOS_BASIS_REQUIRED":
      return d.payErrEosBasis;
    case "EOS_SETTLEMENT_EXCEEDS_BALANCE":
      return d.payErrEosExceeds;
    case "PAYROLL_PAYOUT_EXCEEDS_RUN":
      return d.payErrPayoutExceeds;
    case "PAYROLL_CODE_CONFLICT":
    case "SALARY_COMPONENT_SHAPE":
      return d.payErrCodeConflict;
    case "PAYROLL_ACCOUNT_ENGINE_ONLY":
      return d.payErrEngineOnly;
    case "PURPOSE_NOT_MAPPED":
      return d.payErrPurposeNotMapped;
    case "PERIOD_LOCKED":
      return d.payErrPeriodLocked;
    // PHASE-046 (W-5, D-16): the statutory family's typed errors — the
    // BR-085 fail-closed gate, the verify CAS/SoD conflicts, the bracket
    // set law, the EOSB guards (the W-2 taxonomy's web mirror).
    case "STATUTORY_REQUIRES_VERIFICATION":
      return d.payErrStatutoryRequiresVerification;
    case "STATUTORY_ALREADY_VERIFIED":
      return d.payErrStatutoryAlreadyVerified;
    case "STATUTORY_VERIFY_SOD":
      return d.payErrStatutoryVerifySod;
    case "PIT_BRACKET_SET_INVALID":
      return d.payErrPitBracketSetInvalid;
    case "EOSB_NO_RULE":
      return d.payErrEosbNoRule;
    case "EOSB_TRUE_UP_INVALID":
      return d.payErrEosbTrueUpInvalid;
    case "STATUTORY_NATIONALITY_UNRESOLVED":
      return d.payErrStatutoryNationality;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// -- WEB-036 (PHASE-036): custom fields -------------------------------------------

/** Picks a string detail off a typed error pack (details: { key, reason, … }). */
function detailStringOf(details: unknown, field: string): string {
  if (isRecord(details) && typeof details[field] === "string") {
    return details[field] as string;
  }
  return "";
}

/** The custom-fields typed-error map (BR-057/058/059 + picklists + layouts). */
export function localizedCustomFieldsError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "CUSTOM_FIELD_KEY_TAKEN":
      return d.customFieldsErrorKeyTaken;
    case "CUSTOM_FIELD_KEY_INVALID":
      return formatMessage(d.customFieldsErrorKeyInvalid, {
        reason: detailStringOf(error.details, "reason") || error.message,
      });
    case "CUSTOM_FIELD_CONFIG_INVALID":
      return formatMessage(d.customFieldsErrorConfigInvalid, {
        reason: detailStringOf(error.details, "reason") || error.message,
      });
    case "CUSTOM_FIELD_ENTITY_UNKNOWN":
      return d.customFieldsErrorEntityUnknown;
    case "CUSTOM_FIELD_VALIDATION_MISMATCH":
      return d.customFieldsErrorValidationMismatch;
    case "CUSTOM_FIELD_NOT_FOUND":
    case "PICKLIST_NOT_FOUND":
    case "PICKLIST_OPTION_NOT_FOUND":
    case "FORM_LAYOUT_NOT_FOUND":
      return d.customFieldsErrorNotFound;
    case "CUSTOM_FIELD_ARCHIVED":
      return d.customFieldsErrorArchived;
    case "CUSTOM_FIELD_UNKNOWN_KEY":
      return formatMessage(d.customFieldsErrorUnknownKey, {
        key: detailStringOf(error.details, "key") || "—",
      });
    case "CUSTOM_FIELD_REQUIRED":
      return formatMessage(d.customFieldsErrorRequired, {
        key: detailStringOf(error.details, "key") || "—",
      });
    case "CUSTOM_FIELD_VALUE_INVALID":
      return formatMessage(d.customFieldsErrorValueInvalid, {
        key: detailStringOf(error.details, "key") || "—",
      });
    case "CUSTOM_FIELD_IMMUTABLE":
      return d.customFieldsErrorImmutable;
    case "PICKLIST_KEY_TAKEN":
      return d.customFieldsErrorPicklistKeyTaken;
    case "PICKLIST_ARCHIVED":
      return d.customFieldsErrorPicklistArchived;
    case "PICKLIST_ORDER_INVALID":
      return d.customFieldsErrorPicklistOrderInvalid;
    case "FORM_LAYOUT_INVALID":
      return formatMessage(d.customFieldsErrorLayoutInvalid, {
        reason: detailStringOf(error.details, "reason") || error.message,
      });
    case "FORM_LAYOUT_NATIVE_PROTECTED":
      return formatMessage(d.customFieldsErrorLayoutProtected, {
        violation: detailStringOf(error.details, "violation") || error.message,
      });
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** The data-type vocabulary (FD-18) for definitions tables + selects. */
export function localizedCustomFieldDataType(
  d: Dictionary,
  dataType: string,
): string {
  switch (dataType) {
    case "TEXT":
      return d.customFieldsTypeText;
    case "NUMBER":
      return d.customFieldsTypeNumber;
    case "DATE":
      return d.customFieldsTypeDate;
    case "BOOLEAN":
      return d.customFieldsTypeBoolean;
    case "SELECT":
      return d.customFieldsTypeSelect;
    case "MULTISELECT":
      return d.customFieldsTypeMultiselect;
    case "REFERENCE":
      return d.customFieldsTypeReference;
    default:
      return dataType;
  }
}

/** The form-layout role-override keys (matrix role keys, lowercase). */
export function localizedCustomFieldRole(d: Dictionary, roleKey: string): string {
  switch (roleKey) {
    case "owner":
      return d.customFieldsRoleOwner;
    case "accountant":
      return d.customFieldsRoleAccountant;
    case "sales":
      return d.customFieldsRoleSales;
    case "purchasing":
      return d.customFieldsRolePurchasing;
    case "warehouse":
      return d.customFieldsRoleWarehouse;
    case "cashier":
      return d.customFieldsRoleCashier;
    case "viewer":
      return d.customFieldsRoleViewer;
    case "payroll_officer":
      return d.customFieldsRolePayrollOfficer;
    default:
      return roleKey;
  }
}

/** The custom-field value's display label (optionLabel per locale, else the raw value). */
export function customFieldValueLabel(
  view: { value: unknown; optionLabel?: string; optionLabelAr?: string } | undefined,
  locale: Locale,
): string {
  if (view === undefined || view === null) {
    return "—";
  }
  if (view.value === null || view.value === undefined || view.value === "") {
    return "—";
  }
  if (locale === "ar" && view.optionLabelAr !== undefined && view.optionLabelAr !== "") {
    return view.optionLabelAr;
  }
  if (view.optionLabel !== undefined && view.optionLabel !== "") {
    return view.optionLabel;
  }
  if (Array.isArray(view.value)) {
    return view.value.map((entry) => String(entry)).join(", ");
  }
  if (typeof view.value === "boolean") {
    return view.value ? "✓" : "✗";
  }
  return String(view.value);
}

/**
 * PHASE-040 (T-08): the onboarding/import-toolkit error vocabulary — the
 * ONBOARDING_* domain codes (import jobs, mappings, budget-grid shape, the
 * demo-seed guardrails). Falls back to the generic mapper.
 */
export function localizedOnboardingError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "ONBOARDING_IMPORT_KIND_UNKNOWN":
      return d.toolkitErrKindUnknown;
    case "ONBOARDING_IMPORT_FILE_INVALID":
      return d.toolkitErrFileInvalid;
    case "ONBOARDING_IMPORT_JOB_NOT_FOUND":
      return d.toolkitErrJobNotFound;
    case "ONBOARDING_IMPORT_COMMIT_CONFLICT":
      return d.toolkitErrCommitConflict;
    case "ONBOARDING_IMPORT_NOT_PREVIEWED":
      return d.toolkitErrNotPreviewed;
    case "ONBOARDING_IMPORT_OPTIONS_MISSING":
      return d.toolkitErrOptionsMissing;
    case "ONBOARDING_IMPORT_BUDGET_INVALID":
      return d.toolkitErrBudgetInvalid;
    case "ONBOARDING_IMPORT_MAPPING_INVALID":
    case "ONBOARDING_IMPORT_MAPPING_NOT_FOUND":
      return d.toolkitErrMappingInvalid;
    case "ONBOARDING_DEMO_SEED_REFUSED":
      return d.toolkitErrDemoRefused;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// -- PHASE-045 (T-12/T-13): HR — attendance, leave, shifts & roster -------------------

/** PHASE-045: the derived day-status label map (the derivation law's
 * six verdicts; null renders the honest em-dash caller-side). */
export function localizedHrAttendanceStatus(d: Dictionary, status: string | null): string {
  if (status === null) return "—";
  const map: Record<string, string> = {
    PRESENT: d.hrStatusPresent,
    LATE: d.hrStatusLate,
    ABSENT: d.hrStatusAbsent,
    MISSING_PUNCH: d.hrStatusMissingPunch,
    HOLIDAY: d.hrStatusHoliday,
    ON_LEAVE: d.hrStatusOnLeave,
  };
  return map[status] ?? status;
}

/** PHASE-045: the leave request lifecycle label map. */
export function localizedHrLeaveStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    PENDING: d.hrLeaveStatusPending,
    APPROVED: d.hrLeaveStatusApproved,
    REJECTED: d.hrLeaveStatusRejected,
    CANCELLED: d.hrLeaveStatusCancelled,
  };
  return map[status] ?? status;
}

/** PHASE-045: the import-anomaly quarantine status label map. */
export function localizedHrAnomalyStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    PENDING: d.hrAnomalyPending,
    RESOLVED: d.hrAnomalyResolved,
    REJECTED: d.hrAnomalyRejected,
  };
  return map[status] ?? status;
}

/** PHASE-045: the import-anomaly reason label map (the eight typed
 * quarantine reasons — INVALID_ROW through SESSION_OVERLAP). */
export function localizedHrAnomalyReason(d: Dictionary, reason: string): string {
  const map: Record<string, string> = {
    UNKNOWN_EMPLOYEE: d.hrReasonUnknownEmployee,
    INVALID_ROW: d.hrReasonInvalidRow,
    OUT_OF_RANGE: d.hrReasonOutOfRange,
    DUPLICATE_IN_FILE: d.hrReasonDuplicateInFile,
    ALREADY_IMPORTED: d.hrReasonAlreadyImported,
    DOUBLE_PUNCH_IN: d.hrReasonDoublePunchIn,
    ORPHAN_PUNCH_OUT: d.hrReasonOrphanPunchOut,
    SESSION_OVERLAP: d.hrReasonSessionOverlap,
  };
  return map[reason] ?? reason;
}

/** PHASE-045: the punch-source label map (MANUAL/DEVICE). */
export function localizedHrPunchSource(d: Dictionary, source: string): string {
  if (source === "DEVICE") return d.hrSourceDevice;
  return d.hrSourceManual;
}

/** PHASE-045: the roster cell's provenance label map (ROTATION/MANUAL). */
export function localizedHrRosterSource(d: Dictionary, source: string): string {
  if (source === "MANUAL") return d.hrRosterSourceManual;
  return d.hrRosterSourceRotation;
}

/** PHASE-045: the HR typed-error map (hr-errors.ts + leave-errors.ts —
 * the budgeting/payroll precedent). The A7-sensitive not-founds render
 * one honest message; unknown codes fall back to the generic mapper. */
export function localizedHrError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "SHIFT_NOT_FOUND":
    case "HR_EMPLOYEE_NOT_FOUND":
    case "ATTENDANCE_RECORD_NOT_FOUND":
    case "ATTENDANCE_ANOMALY_NOT_FOUND":
    case "LEAVE_TYPE_NOT_FOUND":
    case "LEAVE_REQUEST_NOT_FOUND":
      return d.hrErrNotFound;
    case "SHIFT_CODE_TAKEN":
      return d.hrErrShiftCodeTaken;
    case "SHIFT_INVALID":
    case "ROSTER_CELL_INVALID":
    case "ROTATION_INVALID":
      return d.hrErrRosterInvalid;
    case "SHIFT_INACTIVE":
      return d.hrErrShiftInactive;
    case "LEAVE_TYPE_INACTIVE":
      return d.hrErrLeaveTypeInactive;
    case "ATTENDANCE_RECORD_INVALID":
    case "LEAVE_TYPE_INVALID":
    case "LEAVE_REQUEST_INVALID":
    case "LEAVE_ACCRUAL_INVALID":
      return d.hrErrShapeInvalid;
    case "ATTENDANCE_SESSION_OVERLAP":
      return d.hrErrPunchOverlap;
    case "ATTENDANCE_DUPLICATE_PUNCH":
      return d.hrErrDuplicatePunch;
    case "ATTENDANCE_IMMUTABLE":
      return d.hrErrImmutable;
    case "ATTENDANCE_IMPORT_INVALID":
      return d.hrErrImportInvalid;
    case "ATTENDANCE_IMPORT_ALREADY_COMMITTED":
      return d.hrErrImportAlreadyCommitted;
    case "ATTENDANCE_ANOMALY_RESOLVED":
      return d.hrErrAnomalyResolved;
    case "LEAVE_REQUEST_DECIDED":
      return d.hrErrLeaveDecided;
    case "LEAVE_BALANCE_INSUFFICIENT":
      return d.hrErrBalanceInsufficient;
    case "LEAVE_SPAN_OVERLAP":
      return d.hrErrLeaveOverlap;
    case "HR_SELF_NOT_LINKED":
      return d.hrErrSelfNotLinked;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// ── PHASE-047 (W-5): the talent plane's localized mirrors ───────────────────

/** The talent statuses (cycle ladder, review states, goal states,
 * applicant stages, vacancy lifecycle, enrollment ladder, program
 * status, position status — every enum the four screens badge). */
export function localizedTalentCycleStatus(d: Dictionary, status: string): string {
  switch (status) {
    case "DRAFT":
      return d.talCycleDraft;
    case "ACTIVE":
      return d.talCycleActive;
    case "CALIBRATION":
      return d.talCycleCalibration;
    case "CLOSED":
      return d.talCycleClosed;
    default:
      return status;
  }
}

export function localizedTalentReviewStatus(d: Dictionary, status: string): string {
  switch (status) {
    case "DRAFT":
      return d.talReviewDraft;
    case "SUBMITTED":
      return d.talReviewSubmitted;
    case "CALIBRATED":
      return d.talReviewCalibrated;
    default:
      return status;
  }
}

export function localizedTalentReviewKind(d: Dictionary, kind: string): string {
  switch (kind) {
    case "MANAGER":
      return d.talKindManager;
    case "SELF":
      return d.talKindSelf;
    case "PEER":
      return d.talKindPeer;
    case "SUBORDINATE":
      return d.talKindSubordinate;
    default:
      return kind;
  }
}

export function localizedTalentGoalStatus(d: Dictionary, status: string): string {
  switch (status) {
    case "ACTIVE":
      return d.talGoalActive;
    case "AT_RISK":
      return d.talGoalAtRisk;
    case "ACHIEVED":
      return d.talGoalAchieved;
    case "CANCELLED":
      return d.talGoalCancelled;
    default:
      return status;
  }
}

export function localizedTalentApplicantStage(d: Dictionary, stage: string): string {
  switch (stage) {
    case "NEW":
      return d.talStageNew;
    case "SCREEN":
      return d.talStageScreen;
    case "INTERVIEW":
      return d.talStageInterview;
    case "OFFER":
      return d.talStageOffer;
    case "HIRED":
      return d.talStageHired;
    case "REJECTED":
      return d.talStageRejected;
    default:
      return stage;
  }
}

export function localizedTalentVacancyStatus(d: Dictionary, status: string): string {
  switch (status) {
    case "OPEN":
      return d.talVacancyOpen;
    case "ON_HOLD":
      return d.talVacancyOnHold;
    case "FILLED":
      return d.talVacancyFilled;
    case "CANCELLED":
      return d.talVacancyCancelled;
    default:
      return status;
  }
}

export function localizedTalentEnrollmentStatus(d: Dictionary, status: string): string {
  switch (status) {
    case "ENROLLED":
      return d.talEnrollEnrolled;
    case "IN_PROGRESS":
      return d.talEnrollInProgress;
    case "COMPLETED":
      return d.talEnrollCompleted;
    case "WITHDRAWN":
      return d.talEnrollWithdrawn;
    default:
      return status;
  }
}

export function localizedTalentProgramKind(d: Dictionary, kind: string): string {
  return kind === "INTERNAL" ? d.talProgramInternal : d.talProgramExternal;
}

export function localizedTalentProgramStatus(d: Dictionary, status: string): string {
  return status === "ACTIVE" ? d.talProgramActive : d.talProgramRetired;
}

export function localizedTalentPositionStatus(d: Dictionary, status: string): string {
  return status === "ACTIVE" ? d.talPositionActive : d.talPositionRetired;
}

export function localizedTalentInterviewMode(d: Dictionary, mode: string): string {
  switch (mode) {
    case "ONSITE":
      return d.talInterviewOnsite;
    case "VIDEO":
      return d.talInterviewVideo;
    case "PHONE":
      return d.talInterviewPhone;
    default:
      return mode;
  }
}

export function localizedTalentVerdict(d: Dictionary, verdict: string): string {
  switch (verdict) {
    case "STRONG_HIRE":
      return d.talVerdictStrongHire;
    case "HIRE":
      return d.talVerdictHire;
    case "NO_HIRE":
      return d.talVerdictNoHire;
    case "STRONG_NO_HIRE":
      return d.talVerdictStrongNoHire;
    default:
      return verdict;
  }
}

export function localizedTalentDocumentKind(d: Dictionary, kind: string): string {
  switch (kind) {
    case "PASSPORT":
      return d.talDocPassport;
    case "IQAMA":
      return d.talDocIqama;
    case "VISA":
      return d.talDocVisa;
    case "CONTRACT":
      return d.talDocContract;
    case "CERTIFICATE":
      return d.talDocCertificate;
    default:
      return d.talDocOther;
  }
}

/** The talent error taxonomy's web mirror (talent-errors.ts — every
 * typed code the four surfaces can meet, localized; the W-2/W-3/W-4
 * engines' refusals render through this map, never a raw code). */
export function localizedTalentError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "TALENT_CYCLE_NOT_FOUND":
    case "COMPETENCY_NOT_FOUND":
    case "COMPETENCY_LEVEL_NOT_FOUND":
    case "VACANCY_NOT_FOUND":
    case "APPLICANT_NOT_FOUND":
    case "TRAINING_PROGRAM_NOT_FOUND":
    case "ORG_UNIT_NOT_FOUND":
    case "POSITION_NOT_FOUND":
    case "EMPLOYEE_DOCUMENT_NOT_FOUND":
    case "INTERVIEW_NOT_FOUND":
    case "TRAINING_ENROLLMENT_NOT_FOUND":
    case "CERTIFICATION_NOT_FOUND":
      return d.talErrNotFound;
    case "TALENT_CODE_TAKEN":
      return d.talErrCodeTaken;
    case "CYCLE_STATE_CONFLICT":
      return d.talErrCycleState;
    case "REVIEW_ALREADY_SUBMITTED":
      return d.talErrReviewSubmitted;
    case "DUPLICATE_ENROLLMENT":
      return d.talErrDuplicateEnrollment;
    case "VACANCY_STATE_CONFLICT":
      return d.talErrVacancyState;
    case "APPLICANT_ALREADY_HIRED":
      return d.talErrAlreadyHired;
    case "INTERVIEW_SLOT_TAKEN":
      return d.talErrSlotTaken;
    case "STAGE_TRANSITION_INVALID":
      return d.talErrStageInvalid;
    case "APPLICANT_NOT_HIREABLE":
      return d.talErrNotHireable;
    case "REOPEN_INVALID":
      return d.talErrReopenInvalid;
    case "GOAL_WEIGHTS_INVALID":
      return d.talErrWeights;
    case "FEEDBACK_BELOW_THRESHOLD":
      return d.talErrBelowThreshold;
    case "ORG_CYCLE_INVALID":
      return d.talErrOrgCycle;
    case "INTERVIEW_NOT_PANELIST":
      return d.talErrNotPanelist;
    case "COMPETENCY_SCALE_INVALID":
    case "TALENT_INVALID":
    case "BRIDGE_IMPORT_INVALID":
      return d.talErrInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// -- PHASE-049 (W-20 — T-13): the maintenance board's vocabularies ----------

/** Work-order statuses (the machine's fixed enum — REQUESTED → PLANNED →
 * IN_PROGRESS → ON_HOLD → COMPLETED; D-03's ladder). */
export function localizedMaintenanceStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    REQUESTED: d.assetsMaintenanceStatusRequested,
    PLANNED: d.assetsMaintenanceStatusPlanned,
    IN_PROGRESS: d.assetsMaintenanceStatusInProgress,
    ON_HOLD: d.assetsMaintenanceStatusOnHold,
    COMPLETED: d.assetsMaintenanceStatusCompleted,
  };
  return map[status] ?? status;
}

/** Work-order priorities (LOW/MEDIUM/HIGH/CRITICAL). */
export function localizedMaintenancePriority(d: Dictionary, priority: string): string {
  const map: Record<string, string> = {
    LOW: d.assetsMaintenancePriorityLow,
    MEDIUM: d.assetsMaintenancePriorityMedium,
    HIGH: d.assetsMaintenancePriorityHigh,
    CRITICAL: d.assetsMaintenancePriorityCritical,
  };
  return map[priority] ?? priority;
}

/** Cost-line leg types (the three collectors — LABOR/PARTS/EXTERNAL). */
export function localizedMaintenanceLegType(d: Dictionary, legType: string): string {
  const map: Record<string, string> = {
    LABOR: d.assetsMaintenanceLegLabor,
    PARTS: d.assetsMaintenanceLegParts,
    EXTERNAL: d.assetsMaintenanceLegExternal,
  };
  return map[legType] ?? legType;
}

/** Plan trigger types (CALENDAR/METER — FA-F-01/FA-F-03). */
export function localizedMaintenanceTriggerType(d: Dictionary, triggerType: string): string {
  const map: Record<string, string> = {
    CALENDAR: d.assetsMaintenanceTriggerCalendar,
    METER: d.assetsMaintenanceTriggerMeter,
  };
  return map[triggerType] ?? triggerType;
}

/** Checklist step results (PASS/FAIL; null is the unset label). */
export function localizedMaintenanceStepResult(
  d: Dictionary,
  result: string | null,
): string {
  if (result === null) {
    return d.assetsMaintenanceResultUnset;
  }
  const map: Record<string, string> = {
    PASS: d.assetsMaintenanceResultPass,
    FAIL: d.assetsMaintenanceResultFail,
  };
  return map[result] ?? result;
}

/** The plan evaluation's NAMED skips (BR-097's own report rows). */
export function localizedMaintenanceSkipReason(d: Dictionary, reason: string): string {
  const map: Record<string, string> = {
    PLAN_NOT_DUE: d.assetsMaintenanceSkipPlanNotDue,
    PLAN_WINDOW_OPEN: d.assetsMaintenanceSkipPlanWindowOpen,
    PLAN_INACTIVE: d.assetsMaintenanceSkipPlanInactive,
    METER_NO_READING: d.assetsMaintenanceSkipMeterNoReading,
  };
  return map[reason] ?? reason;
}

/** CMMS typed refusals (the cmms-errors codes the board can meet; the
 * engine's own messages ride the TypedRefusalPanel's details — this is
 * the one-line localized summary, never a replacement for the payload). */
export function localizedCmmsError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "WORK_ORDER_STATE_ERROR":
      return d.assetsErrWorkOrderState;
    case "WORK_ORDER_COMPLETED":
      return d.assetsErrWorkOrderCompleted;
    case "WORK_ORDER_STEPS_OPEN":
      return d.assetsErrWorkOrderStepsOpen;
    case "WORK_ORDER_ZERO_TOTAL":
      return d.assetsErrWorkOrderZeroTotal;
    case "WORK_ORDER_COMPLETION_RACE":
      return d.assetsErrWorkOrderCompletionRace;
    case "WORK_ORDER_STEP_NOT_FOUND":
      return d.assetsErrWorkOrderStepNotFound;
    case "COST_LINE_NOT_FOUND":
      return d.assetsErrCostLineNotFound;
    case "COST_LINE_UNPRICED":
      return d.assetsErrCostLineUnpriced;
    case "CMMS_INPUT_INVALID":
      return d.assetsErrCmmsInput;
    case "ASSET_NOT_OPERABLE":
      return d.assetsErrAssetNotOperable;
    case "PLAN_TRIGGER_SHAPE":
      return d.assetsErrPlanTriggerShape;
    case "PLAN_WINDOW_OPEN":
      return d.assetsErrPlanWindowOpen;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// -- PHASE-049 (W-21 — T-14): the meters/transfers vocabularies ----------

/** Meter types (HOURS/KM/PRODUCTION/CUSTOM — FA-F-05). */
export function localizedMeterType(d: Dictionary, type: string): string {
  const map: Record<string, string> = {
    HOURS: d.assetsMetersTypeHours,
    KM: d.assetsMetersTypeKm,
    PRODUCTION: d.assetsMetersTypeProduction,
    CUSTOM: d.assetsMetersTypeCustom,
  };
  return map[type] ?? type;
}

/** Reading sources (MANUAL/JOB/IMPORT — the JOB link law). */
export function localizedReadingSource(d: Dictionary, source: string): string {
  const map: Record<string, string> = {
    MANUAL: d.assetsMetersSourceManual,
    JOB: d.assetsMetersSourceJob,
    IMPORT: d.assetsMetersSourceImport,
  };
  return map[source] ?? source;
}

/** Transfer statuses (DRAFT → SUBMITTED → APPROVED/REJECTED — the ladder). */
export function localizedTransferStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.assetsTransfersStatusDraft,
    SUBMITTED: d.assetsTransfersStatusSubmitted,
    APPROVED: d.assetsTransfersStatusApproved,
    REJECTED: d.assetsTransfersStatusRejected,
  };
  return map[status] ?? status;
}

/** The W-21 typed-refusal codes (the cmms-errors classes the new surfaces
 * meet; the one-line localized summary — the engine's own message rides the
 * TypedRefusalPanel's details). */
export function localizedCmmsTransferError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "METER_REGRESSION":
      return d.assetsErrMeterRegression;
    case "ODOMETER_NOT_KM":
      return d.assetsErrOdometerNotKm;
    case "ODOMETER_ALREADY_DESIGNATED":
      return d.assetsErrOdometerAlready;
    case "READING_JOB_LINK":
    case "READING_WORK_ORDER_NOT_FOUND":
      return d.assetsErrReadingJobLink;
    case "ASSET_METER_NOT_FOUND":
      return d.assetsErrMeterNotFound;
    case "TRANSFER_STATE_ERROR":
      return d.assetsErrTransferState;
    case "TRANSFER_STALE":
      return d.assetsErrTransferStale;
    case "TRANSFER_RACE":
      return d.assetsErrTransferRace;
    case "TRANSFER_SELF_APPROVAL_BLOCKED":
      return d.assetsErrTransferSelf;
    case "TRANSFER_REJECT_REASON_REQUIRED":
      return d.assetsErrTransferReason;
    case "PURPOSE_NOT_MAPPED":
      return d.assetsErrPurposeMapped;
    case "TAG_CODE_INVALID":
      return d.assetsErrTagInvalid;
    case "TAG_NOT_FOUND":
      return d.assetsErrTagNotFound;
    case "TAG_ALREADY_PRINTED":
      return d.assetsErrTagAlreadyPrinted;
    case "INVALID_AMOUNT":
      // The fixed-assets input law (the 0108 family's write path rides it).
      return d.assetsErrCmmsInput;
    default:
      return localizedCmmsError(d, error, retryAfterSeconds);
  }
}

// -- PHASE-050 (W-29 — T-15): the QMS vocabularies ---------------------------

/**
 * Quality typed refusals (the quality-errors codes the QMS boards can
 * meet; the engine's own messages ride the TypedRefusalPanel's details —
 * this is the one-line localized summary, never a replacement for the
 * payload). Falls through to the generic API mapping for every code
 * outside the quality family (the localizedCmmsError precedent).
 */
export function localizedQualityError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "BATCH_QUALITY_HELD":
      return d.qualityErrBatchHeld;
    case "HOLD_RELEASE_DISPOSITION_REQUIRED":
      return d.qualityErrHoldReleaseDisposition;
    case "BATCH_QUALITY_HOLD_STATE":
      return d.qualityErrHoldState;
    case "BATCH_QUALITY_HOLD_NOT_FOUND":
      return d.qualityErrHoldNotFound;
    case "BATCH_HOLD_ALREADY_ACTIVE":
      return d.qualityErrHoldAlreadyActive;
    case "NCR_RECORD_NOT_FOUND":
      return d.qualityErrNcrNotFound;
    case "NCR_STATE_ERROR":
      return d.qualityErrNcrState;
    case "NCR_DISPOSITION_REQUIRED":
      return d.qualityErrNcrDispositionRequired;
    case "NCR_AFFECTED_QTY_ABOVE_ON_HAND":
      return d.qualityErrNcrQtyAboveOnHand;
    case "CAPA_RECORD_NOT_FOUND":
      return d.qualityErrCapaNotFound;
    case "CAPA_STATE_ERROR":
      return d.qualityErrCapaState;
    case "CAPA_COST_ALREADY_RECORDED":
      return d.qualityErrCapaCostAlready;
    case "CAPA_ACTIONS_PENDING":
      return d.qualityErrCapaActionsPending;
    case "CAPA_EFFECTIVENESS_REQUIRED":
      return d.qualityErrCapaEffectiveness;
    case "CALIBRATION_RECORD_NOT_FOUND":
      return d.qualityErrCalibrationNotFound;
    case "CALIBRATION_DUE_DATE_INVALID":
      return d.qualityErrCalibrationDueDate;
    case "QUALITY_INSTRUMENT_NOT_FOUND":
      return d.qualityErrInstrumentNotFound;
    case "QUALITY_SPECIFICATION_NOT_FOUND":
      return d.qualityErrSpecNotFound;
    case "QUALITY_SPECIFICATION_DUPLICATE":
      return d.qualityErrSpecDuplicate;
    case "QUALITY_SPEC_BAND_INVALID":
      return d.qualityErrSpecBand;
    case "QUALITY_INSPECTION_NOT_FOUND":
      return d.qualityErrInspectionNotFound;
    case "QUALITY_INPUT_INVALID":
      return d.qualityErrInputInvalid;
    case "SPC_SUBGROUP_SIZE_INVALID":
      return d.qualityErrSpcSubgroupSize;
    case "SPC_INSUFFICIENT_SAMPLES":
      return d.qualityErrSpcInsufficient;
    case "SUPPLIER_QUALITY_PARTNER_NOT_FOUND":
      return d.qualityErrSupplierPartner;
    case "COA_DOCUMENT_NOT_FOUND":
      return d.qualityErrCoaNotFound;
    case "COA_GATE_BLOCKED":
      return d.qualityErrCoaGateBlocked;
    case "COA_NO_SPECIFICATIONS":
      return d.qualityErrCoaNoSpecs;
    case "COMPLAINT_NOT_FOUND":
      return d.qualityErrComplaintNotFound;
    case "COMPLAINT_STATE":
      return d.qualityErrComplaintState;
    case "RECALL_RECORD_NOT_FOUND":
      return d.qualityErrRecallNotFound;
    case "RECALL_STATE":
      return d.qualityErrRecallState;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** The shared severity vocabulary (LOW/MEDIUM/HIGH/CRITICAL — the NCR and
 * complaints boards' own ladder). */
export function localizedQualitySeverity(d: Dictionary, severity: string): string {
  const map: Record<string, string> = {
    LOW: d.qualitySeverityLow,
    MEDIUM: d.qualitySeverityMedium,
    HIGH: d.qualitySeverityHigh,
    CRITICAL: d.qualitySeverityCritical,
  };
  return map[severity] ?? severity;
}

/** NCR statuses (OPEN/DISPOSITIONED/CLOSED — BR-102's ladder). */
export function localizedNcrStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    OPEN: d.qualityNcrStatusOpen,
    DISPOSITIONED: d.qualityNcrStatusDispositioned,
    CLOSED: d.qualityNcrStatusClosed,
  };
  return map[status] ?? status;
}

/** NCR sources (INSPECTION/PRODUCTION/COMPLAINT/SUPPLIER). */
export function localizedNcrSource(d: Dictionary, source: string): string {
  const map: Record<string, string> = {
    INSPECTION: d.qualityNcrSourceInspection,
    PRODUCTION: d.qualityNcrSourceProduction,
    COMPLAINT: d.qualityNcrSourceComplaint,
    SUPPLIER: d.qualityNcrSourceSupplier,
  };
  return map[source] ?? source;
}

/** NCR dispositions (REWORK/SCRAP/ACCEPT/RETURN_TO_SUPPLIER — G-62's door). */
export function localizedNcrDisposition(d: Dictionary, disposition: string): string {
  const map: Record<string, string> = {
    REWORK: d.qualityNcrDispositionRework,
    SCRAP: d.qualityNcrDispositionScrap,
    ACCEPT: d.qualityNcrDispositionAccept,
    RETURN_TO_SUPPLIER: d.qualityNcrDispositionReturnToSupplier,
  };
  return map[disposition] ?? disposition;
}

/** CAPA statuses (OPEN/IN_PROGRESS/CLOSED). */
export function localizedCapaStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    OPEN: d.qualityCapaStatusOpen,
    IN_PROGRESS: d.qualityCapaStatusInProgress,
    CLOSED: d.qualityCapaStatusClosed,
  };
  return map[status] ?? status;
}

/** Calibration results (PASS/FAIL/ADJUSTED). */
export function localizedCalibrationResult(d: Dictionary, result: string): string {
  const map: Record<string, string> = {
    PASS: d.qualityCalibrationResultPass,
    FAIL: d.qualityCalibrationResultFail,
    ADJUSTED: d.qualityCalibrationResultAdjusted,
  };
  return map[result] ?? result;
}

/** SPC sample sources (MANUAL/PRODUCTION/INSPECTION — the 0113 domain). */
export function localizedSpcSource(d: Dictionary, source: string): string {
  const map: Record<string, string> = {
    MANUAL: d.qualitySpcSourceManual,
    PRODUCTION: d.qualitySpcSourceProduction,
    INSPECTION: d.qualitySpcSourceInspection,
  };
  return map[source] ?? source;
}

/** Complaint statuses (NEW/TRIAGED/IN_PROGRESS/RESOLVED/CLOSED — Q-08's
 * ladder). */
export function localizedComplaintStatus(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    NEW: d.qualityComplaintsStatusNew,
    TRIAGED: d.qualityComplaintsStatusTriaged,
    IN_PROGRESS: d.qualityComplaintsStatusInProgress,
    RESOLVED: d.qualityComplaintsStatusResolved,
    CLOSED: d.qualityComplaintsStatusClosed,
  };
  return map[status] ?? status;
}

/** Complaint channels (PHONE/EMAIL/WALK_IN/PORTAL/SOCIAL/OTHER). */
export function localizedComplaintChannel(d: Dictionary, channel: string): string {
  const map: Record<string, string> = {
    PHONE: d.qualityComplaintsChannelPhone,
    EMAIL: d.qualityComplaintsChannelEmail,
    WALK_IN: d.qualityComplaintsChannelWalkIn,
    PORTAL: d.qualityComplaintsChannelPortal,
    SOCIAL: d.qualityComplaintsChannelSocial,
    OTHER: d.qualityComplaintsChannelOther,
  };
  return map[channel] ?? channel;
}

/** The COA gate verdicts (BR-104's three shapes + the coverage verdicts). */
export function localizedCoaGateVerdict(d: Dictionary, gate: string): string {
  const map: Record<string, string> = {
    PASS: d.qualityCoaVerdictPass,
    PASS_UNBANDED: d.qualityCoaVerdictPassUnbanded,
    PASS_DEVIATION_ACCEPTED: d.qualityCoaVerdictPassDeviation,
    FAIL_OUTSIDE: d.qualityCoaVerdictFailOutside,
  };
  return map[gate] ?? gate;
}

/** The tolerance fold's verdicts (the ONLY evaluator's own vocabulary). */
export function localizedCoaToleranceVerdict(d: Dictionary, verdict: string): string {
  const map: Record<string, string> = {
    UNBANDED: d.qualityCoaToleranceUnbanded,
    WITHIN: d.qualityCoaToleranceWithin,
    ABOVE_UCL: d.qualityCoaToleranceAboveUcl,
    BELOW_LCL: d.qualityCoaToleranceBelowLcl,
  };
  return map[verdict] ?? verdict;
}

// ── PHASE-051 (W-39 — T-14, the trade plane's localizers) ────────────────────

/** The trade family's error codes (the 55-code taxonomy — the W-34…W-38
 * engines' own typed refusals + the W-39 certificates' four; every code
 * the controllers can surface, localized; unknown codes fall back to the
 * engine's own message). */
export function localizedTradeError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "TRADE_INPUT_INVALID":
      return d.tradeErrInputInvalid;
    case "LC_RECORD_NOT_FOUND":
      return d.tradeErrLcNotFound;
    case "LC_DUPLICATE":
      return d.tradeErrLcDuplicate;
    case "LC_STATE":
      return d.tradeErrLcState;
    case "LC_MARGIN_SHAPE":
      return d.tradeErrLcMarginShape;
    case "LC_BANK_ACCOUNT_INVALID":
      return d.tradeErrLcBankAccount;
    case "LC_AMENDMENT_INVALID":
      return d.tradeErrLcAmendment;
    case "LC_DOCUMENT_DUPLICATE":
      return d.tradeErrLcDocumentDuplicate;
    case "LC_CHECKLIST_STATE":
      return d.tradeErrLcChecklistState;
    case "LC_SWEEP_THRESHOLDS_INVALID":
      return d.tradeErrLcSweepThresholds;
    case "COLLECTION_RECORD_NOT_FOUND":
      return d.tradeErrCollectionNotFound;
    case "COLLECTION_DUPLICATE":
      return d.tradeErrCollectionDuplicate;
    case "COLLECTION_STATE":
      return d.tradeErrCollectionState;
    case "COLLECTION_USANCE_INVALID":
      return d.tradeErrCollectionUsance;
    case "COLLECTION_SETTLEMENT_INVALID":
      return d.tradeErrCollectionSettlement;
    case "INCOTERM_RECORD_NOT_FOUND":
      return d.tradeErrIncotermNotFound;
    case "INCOTERM_DUPLICATE":
      return d.tradeErrIncotermDuplicate;
    case "INCOTERM_INVALID":
      return d.tradeErrIncotermInvalid;
    case "INCOTERM_CODE_FROZEN":
      return d.tradeErrIncotermCodeFrozen;
    case "INCOTERM_INACTIVE":
      return d.tradeErrIncotermInactive;
    case "ORDER_INCOTERM_REQUIRED":
      return d.tradeErrOrderIncotermRequired;
    case "BL_RECORD_NOT_FOUND":
      return d.tradeErrBlNotFound;
    case "BL_DUPLICATE":
      return d.tradeErrBlDuplicate;
    case "PACKING_LIST_RECORD_NOT_FOUND":
      return d.tradeErrPlNotFound;
    case "PACKING_LIST_DUPLICATE":
      return d.tradeErrPlDuplicate;
    case "TRANSPORT_INPUT_INVALID":
      return d.tradeErrTransportInput;
    case "TRACKING_EVENT_INVALID":
      return d.tradeErrTrackingEvent;
    case "DECLARATION_RECORD_NOT_FOUND":
      return d.tradeErrDeclarationNotFound;
    case "DECLARATION_DUPLICATE":
      return d.tradeErrDeclarationDuplicate;
    case "DECLARATION_STATE":
      return d.tradeErrDeclarationState;
    case "DECLARATION_LINE_INVALID":
      return d.tradeErrDeclarationLine;
    case "DECLARATION_INCOMPLETE":
      return d.tradeErrDeclarationIncomplete;
    case "DECLARATION_REQUIRED":
      return d.tradeErrDeclarationRequired;
    case "DECLARATION_LINK_NOT_FOUND":
      return d.tradeErrDeclarationLink;
    case "DECLARATION_LANDED_COST_DUPLICATE":
      return d.tradeErrDeclarationLandedCostDuplicate;
    case "DECLARATION_LINE_TIE_INVALID":
      return d.tradeErrDeclarationLineTie;
    case "CUSTOMS_PURPOSE_NOT_MAPPED":
      return d.tradeErrCustomsPurpose;
    case "HS_CODE_RECORD_NOT_FOUND":
      return d.tradeErrHsNotFound;
    case "HS_CODE_DUPLICATE":
      return d.tradeErrHsDuplicate;
    case "HS_CODE_INVALID":
      return d.tradeErrHsInvalid;
    case "HS_CODE_FROZEN":
      return d.tradeErrHsFrozen;
    case "BONDED_MOVE_RECORD_NOT_FOUND":
      return d.tradeErrBondedNotFound;
    case "BONDED_MOVE_DUPLICATE":
      return d.tradeErrBondedDuplicate;
    case "BONDED_MOVE_STATE":
      return d.tradeErrBondedState;
    case "BONDED_LINE_INVALID":
      return d.tradeErrBondedLine;
    case "BONDED_RELEASE_SHAPE":
      return d.tradeErrBondedReleaseShape;
    case "BONDED_STOCK_SUSPENDED":
      return d.tradeErrBondedStockSuspended;
    case "DRAWBACK_CLAIM_RECORD_NOT_FOUND":
      return d.tradeErrDrawbackNotFound;
    case "DRAWBACK_CLAIM_DUPLICATE":
      return d.tradeErrDrawbackDuplicate;
    case "DRAWBACK_CLAIM_STATE":
      return d.tradeErrDrawbackState;
    case "DRAWBACK_EVIDENCE_REQUIRED":
      return d.tradeErrDrawbackEvidence;
    case "CERTIFICATE_RECORD_NOT_FOUND":
      return d.tradeErrCertificateNotFound;
    case "CERTIFICATE_DUPLICATE":
      return d.tradeErrCertificateDuplicate;
    case "CERTIFICATE_INPUT_INVALID":
      return d.tradeErrCertificateInput;
    case "CERTIFICATE_LINK_NOT_FOUND":
      return d.tradeErrCertificateLink;
    case "CERTIFICATE_LINE_INVALID":
      return d.tradeErrCertificateLine;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/** The LC ladder's rungs (the engine's own status vocabulary). */
export function tradeLcStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.tradeLcStatusDraft,
    ISSUED: d.tradeLcStatusIssued,
    SETTLED: d.tradeLcStatusSettled,
    RETIRED: d.tradeLcStatusRetired,
    CANCELLED: d.tradeLcStatusCancelled,
    EXPIRED: d.tradeLcStatusExpired,
  };
  return map[status] ?? status;
}

/** The collections ladder's rungs (D/P + D/A share the fold). */
export function tradeCollectionStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.tradeCollectionStatusDraft,
    PRESENTED: d.tradeCollectionStatusPresented,
    ACCEPTED: d.tradeCollectionStatusAccepted,
    SETTLED: d.tradeCollectionStatusSettled,
    CANCELLED: d.tradeCollectionStatusCancelled,
  };
  return map[status] ?? status;
}

/** The declarations ladder's rungs (the customs engine's own vocabulary). */
export function tradeDeclarationStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.tradeDeclarationStatusDraft,
    SUBMITTED: d.tradeDeclarationStatusSubmitted,
    ACCEPTED: d.tradeDeclarationStatusAccepted,
    COMPLETED: d.tradeDeclarationStatusCompleted,
    CANCELLED: d.tradeDeclarationStatusCancelled,
  };
  return map[status] ?? status;
}

/** The tracking fold's monotone ladder (BOOKED → DEPARTED → ARRIVED →
 * CLEARED → DELIVERED — the documents' driven status). */
export function tradeShipmentStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    BOOKED: d.tradeShipmentStatusBooked,
    DEPARTED: d.tradeShipmentStatusDeparted,
    ARRIVED: d.tradeShipmentStatusArrived,
    CLEARED: d.tradeShipmentStatusCleared,
    DELIVERED: d.tradeShipmentStatusDelivered,
  };
  return map[status] ?? status;
}

/** The drawback ladder (BR-108's own vocabulary). */
export function tradeDrawbackStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    DRAFT: d.tradeDrawbackStatusDraft,
    SUBMITTED: d.tradeDrawbackStatusSubmitted,
    UNDER_REVIEW: d.tradeDrawbackStatusUnderReview,
    APPROVED: d.tradeDrawbackStatusApproved,
    REJECTED: d.tradeDrawbackStatusRejected,
    PAID: d.tradeDrawbackStatusPaid,
  };
  return map[status] ?? status;
}

/** The bonded register's move kinds + rungs (G-66/BR-107's own vocabulary). */
export function tradeBondedStatusLabel(d: Dictionary, value: string): string {
  const map: Record<string, string> = {
    IN_BOND: d.tradeBondedKindInBond,
    RELEASE: d.tradeBondedKindRelease,
    DRAFT: d.tradeBondedStatusDraft,
    EXECUTED: d.tradeBondedStatusExecuted,
  };
  return map[value] ?? value;
}

// ── PHASE-052 (W-48 — the workflow web plane) ──────────────────────────────

/** The doc-type label (the closed trigger registry, D-05's ruling (ج) —
 * the four bound surfaces; every doc type outside the set keeps its
 * existing behavior byte-identical). */
export function workflowDocLabel(
  d: Dictionary,
  triggerEntity: string,
): string {
  switch (triggerEntity) {
    case "manual_journal":
      return d.workflowDocManualJournal;
    case "purchase_order":
      return d.workflowDocPurchaseOrder;
    case "change_order":
      return d.workflowDocChangeOrder;
    case "duty_drawback_claim":
      return d.workflowDocDrawbackClaim;
    default:
      return triggerEntity;
  }
}

/** The step-state ladder (PP-17's own vocabulary — the frozen history
 * renders the state by its own word). */
export function workflowStepStateLabel(d: Dictionary, status: string): string {
  switch (status) {
    case "PENDING":
      return d.workflowStatePending;
    case "APPROVED":
      return d.workflowStateApproved;
    case "REJECTED":
      return d.workflowStateRejected;
    case "SKIPPED":
      return d.workflowStateSkipped;
    case "DELEGATED":
      return d.workflowStateDelegated;
    default:
      return status;
  }
}

/** The step type (the W-10 scope note's three — APPROVAL / NOTIFICATION /
 * TASK; free-form custom actions are OUT). */
export function workflowStepTypeLabel(d: Dictionary, stepType: string): string {
  switch (stepType) {
    case "APPROVAL":
      return d.workflowTypeApproval;
    case "NOTIFICATION":
      return d.workflowTypeNotification;
    case "TASK":
      return d.workflowTypeTask;
    default:
      return stepType;
  }
}

/** The instance (chain) state. */
export function workflowInstanceStatusLabel(d: Dictionary, status: string): string {
  switch (status) {
    case "ACTIVE":
      return d.workflowInstanceActive;
    case "COMPLETED":
      return d.workflowInstanceCompleted;
    case "CANCELLED":
      return d.workflowInstanceCancelled;
    default:
      return status;
  }
}

/** The typed workflow refusals (the error.filter family's own codes —
 * W-47's registration + W-48's surfaces render them localized; the
 * refusal PANELS still render the full payloads, never this summary). */
export function localizedWorkflowError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "WORKFLOW_INPUT_INVALID":
    case "VALIDATION_ERROR":
      return d.workflowErrInputInvalid;
    case "WORKFLOW_CONDITION_INVALID":
      return d.workflowErrConditionInvalid;
    case "WORKFLOW_STEP_INSTANCE_NOT_FOUND":
      return d.workflowErrStepNotFound;
    case "WORKFLOW_STEP_ALREADY_ACTED":
      return d.workflowErrAlreadyActed;
    case "WORKFLOW_TOKEN_EXPIRED":
      return d.workflowErrTokenExpired;
    case "WORKFLOW_TOKEN_ACTOR_MISMATCH":
      return d.workflowErrActorMismatch;
    case "WORKFLOW_STEP_STATE":
      return d.workflowErrStepState;
    case "WORKFLOW_INSTANCE_IMMUTABLE":
      return d.workflowErrInstanceImmutable;
    case "WORKFLOW_SELF_APPROVAL_BLOCKED":
      return d.workflowErrSelfApproval;
    case "WORKFLOW_DELEGATION_CIRCULAR":
      return d.workflowErrDelegationCircular;
    case "WORKFLOW_ASSIGNEE_UNRESOLVABLE":
      return d.workflowErrAssigneeUnresolvable;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// -- PHASE-055 (W-91 — T-11, D-15): the public API platform's typed error
// localizer (the api-platform module's ERROR_MODEL codes; the A7-parity
// class — the not-founds render the one shared wording, no existence
// disclosure) + the register status vocabularies.

/** The key register's status ladder (INV-040's display face). */
export function localizedApiKeyStatus(d: Dictionary, status: string): string {
  if (status === "ACTIVE") return d.apiKeysStatusActive;
  if (status === "REVOKED") return d.apiKeysStatusRevoked;
  return status;
}

/** The endpoint register's ladder (the auto-disable state included). */
export function localizedWebhookStatus(d: Dictionary, status: string): string {
  if (status === "ACTIVE") return d.webhooksStatusActive;
  if (status === "DISABLED") return d.webhooksStatusDisabled;
  return status;
}

/** The delivery ledger's ladder (EXHAUSTED — never FAILED: the auto-disable
 * at the attempt cap, W-88's own naming law). */
export function localizedDeliveryStatus(d: Dictionary, status: string): string {
  if (status === "PENDING") return d.webhooksDeliveryStatusPending;
  if (status === "DELIVERED") return d.webhooksDeliveryStatusDelivered;
  if (status === "EXHAUSTED") return d.webhooksDeliveryStatusExhausted;
  return status;
}

export function localizedApiPlatformError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "API_KEY_NOT_FOUND":
    case "WEBHOOK_NOT_FOUND":
    case "WEBHOOK_DELIVERY_NOT_FOUND":
      return d.errorsNotFound;
    case "API_KEY_NAME_REQUIRED":
      return d.apiKeysErrNameRequired;
    case "API_KEY_SCOPES_REQUIRED":
      return d.apiKeysErrScopesRequired;
    case "API_SCOPE_UNKNOWN":
      return d.apiKeysErrScopeUnknown;
    case "API_SCOPE_PRIVILEGE_FLOOR":
      return d.apiKeysErrPrivilegeFloor;
    case "API_KEY_ROTATION_PAIR_INVALID":
      return d.apiKeysErrRotationPair;
    case "WEBHOOK_URL_INVALID":
      return d.webhooksErrUrl;
    case "WEBHOOK_EVENT_TYPES_REQUIRED":
      return d.webhooksErrEventTypesRequired;
    case "WEBHOOK_EVENT_TYPE_UNKNOWN":
      return d.webhooksErrEventTypeUnknown;
    case "WEBHOOK_ENDPOINT_DISABLED":
      return d.webhooksErrEndpointDisabled;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

// -- PHASE-056 (W-110 — T-15, D-15): the payments & commerce integrations'
// status vocabularies + the typed refusal families (the boards' own
// localizers — the ladders render localized, the identifiers mono/LTR).

/** The payment-link register's lifecycle ladder (the 0165 CHECK's own
 * vocabulary, D-09's ladder + the 0172 REFUNDED terminal). */
export function localizedPaymentLinkStatus(d: Dictionary, status: string): string {
  if (status === "ISSUED") return d.paymentLinksStatusIssued;
  if (status === "PAID") return d.paymentLinksStatusPaid;
  if (status === "EXPIRED") return d.paymentLinksStatusExpired;
  if (status === "CANCELLED") return d.paymentLinksStatusCancelled;
  if (status === "REFUNDED") return d.paymentLinksStatusRefunded;
  return status;
}

/** The provider-events ledger's outcome ladder (the W-101 ingestion
 * register's own vocabulary — REJECTED is the signature floor's own
 * record, IGNORED the no-op's own record). */
export function localizedProviderEventStatus(d: Dictionary, status: string): string {
  if (status === "RECEIVED") return d.paymentEventsStatusReceived;
  if (status === "PROCESSED") return d.paymentEventsStatusProcessed;
  if (status === "IGNORED") return d.paymentEventsStatusIgnored;
  if (status === "REJECTED") return d.paymentEventsStatusRejected;
  return status;
}

/** The commerce connections' ladder (the 0166 CHECK's own vocabulary —
 * the honest health state VERBATIM, never a fabricated healthy face). */
export function localizedChannelStatus(d: Dictionary, status: string): string {
  if (status === "CONNECTED") return d.channelsStatusConnected;
  if (status === "TOKEN_EXPIRED") return d.channelsStatusTokenExpired;
  if (status === "DISCONNECTED") return d.channelsStatusDisconnected;
  if (status === "ERROR") return d.channelsStatusError;
  return status;
}

/** The carrier shipments' ladder (the 0167 CHECK's own vocabulary — the
 * quote/label/transit/delivered transitions). */
export function localizedCarrierShipmentStatus(d: Dictionary, status: string): string {
  if (status === "QUOTED") return d.carriersStatusQuoted;
  if (status === "LABEL_CREATED") return d.carriersStatusLabelCreated;
  if (status === "IN_TRANSIT") return d.carriersStatusInTransit;
  if (status === "DELIVERED") return d.carriersStatusDelivered;
  if (status === "FAILED") return d.carriersStatusFailed;
  if (status === "CANCELLED") return d.carriersStatusCancelled;
  return status;
}

/** The payments + integrations typed refusal family (the boards' own
 * localizer — every typed floor named, the A7-parity not-founds sharing
 * the one wording). */
export function localizedIntegrationsError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "PAYMENT_LINK_NOT_FOUND":
    case "PAYMENT_LINK_INVOICE_NOT_FOUND":
    case "PAYMENT_WEBHOOK_UNRESOLVED":
    case "COMMERCE_CONNECTION_NOT_FOUND":
    case "CARRIER_SHIPMENT_NOT_FOUND":
    case "CARRIER_INVOICE_NOT_FOUND":
    case "STAGED_ORDER_NOT_FOUND":
      return d.errorsNotFound;
    case "PAYMENT_LINK_INVOICE_NOT_POSTABLE":
      return d.paymentLinksErrInvoiceNotPostable;
    case "PAYMENT_LINK_ALREADY_ISSUED":
      return d.paymentLinksErrAlreadyIssued;
    case "PAYMENT_LINK_STATE_INVALID":
      return d.paymentLinksErrStateInvalid;
    case "PAYMENT_LINK_PROVIDER_UNKNOWN":
      return d.paymentLinksErrProviderUnknown;
    case "PAYMENT_LINK_AMOUNT_INVALID":
      return d.paymentLinksErrAmountInvalid;
    case "PAYMENT_LINK_RECIPIENT_MISSING":
      return d.paymentLinksErrRecipientMissing;
    case "PAYMENT_LINK_RECIPIENT_INVALID":
      return d.paymentLinksErrRecipientInvalid;
    case "PAYMENT_REFUND_STATE_INVALID":
      return d.paymentLinksErrRefundStateInvalid;
    case "PAYMENT_REFUND_AMOUNT_INVALID":
      return d.paymentLinksErrRefundAmountInvalid;
    case "PAYMENT_REFUND_PAYMENT_REF_MISSING":
      return d.paymentLinksErrRefundPaymentRefMissing;
    case "COMMERCE_OAUTH_EXCHANGE_FAILED":
      return d.channelsErrExchangeFailed;
    case "COMMERCE_PLATFORM_INVALID":
      return d.channelsErrPlatformInvalid;
    case "COMMERCE_STORE_URL_INVALID":
      return d.channelsErrStoreUrlInvalid;
    case "COMMERCE_CONNECTION_LIFECYCLE_CONFLICT":
      return d.channelsErrLifecycleConflict;
    case "COMMERCE_REFRESH_UNSUPPORTED":
      return d.channelsErrRefreshUnsupported;
    case "CARRIER_INVALID":
      return d.carriersErrCarrierInvalid;
    case "CARRIER_WIRE_NOT_VALIDATED":
      return d.carriersErrWireNotValidated;
    case "CARRIER_SHIPMENT_LIFECYCLE_CONFLICT":
      return d.carriersErrLifecycleConflict;
    case "CARRIER_NOTIFICATION_RECIPIENT_MISSING":
      return d.carriersErrRecipientMissing;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

/**
 * PHASE-059 (W-162 — T-10, D-10): the 0193 status vocabularies' label
 * maps (the registers' own CHECK floors — the jobCardStatusLabel
 * contract: unknown statuses pass through verbatim).
 */

/** The component status vocabulary (OPERATIONAL | DEGRADED | PARTIAL_OUTAGE | OUTAGE | MAINTENANCE). */
export function statusComponentLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    OPERATIONAL: d.statusVocabOperational,
    DEGRADED: d.statusVocabDegraded,
    PARTIAL_OUTAGE: d.statusVocabPartialOutage,
    OUTAGE: d.statusVocabOutage,
    MAINTENANCE: d.statusVocabMaintenance,
  };
  return map[status] ?? status;
}

/** The incident ladder (INVESTIGATING → IDENTIFIED → MONITORING → RESOLVED). */
export function statusIncidentLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    INVESTIGATING: d.incidentVocabInvestigating,
    IDENTIFIED: d.incidentVocabIdentified,
    MONITORING: d.incidentVocabMonitoring,
    RESOLVED: d.incidentVocabResolved,
  };
  return map[status] ?? status;
}

/** The incident severity vocabulary (MINOR | MAJOR | CRITICAL). */
export function statusSeverityLabel(d: Dictionary, severity: string): string {
  const map: Record<string, string> = {
    MINOR: d.severityVocabMinor,
    MAJOR: d.severityVocabMajor,
    CRITICAL: d.severityVocabCritical,
  };
  return map[severity] ?? severity;
}

/**
 * PHASE-059 (W-162): the status-error family (status-errors.ts codes →
 * dictionary — the jobs-console contract: the typed not-founds render
 * the A7 parity message; the state guards render their own).
 */
export function localizedStatusOpsError(
  d: Dictionary,
  error: { code: string; message: string },
): string {
  switch (error.code) {
    case "platform/status-component-not-found":
    case "platform/status-incident-not-found":
      return d.errorsNotFound;
    case "platform/status-component-key-invalid":
    case "platform/status-component-status-invalid":
    case "platform/status-incident-transition-invalid":
      return d.errorsValidation;
    default:
      return error.message;
  }
}

/**
 * PHASE-059 (W-163 — T-11, D-11/D-12): the support/KB vocabularies' label
 * maps (the jobCardStatusLabel contract: unknown values pass verbatim).
 */
export function ticketStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    NEW: d.ticketVocabNew,
    OPEN: d.ticketVocabOpen,
    IN_PROGRESS: d.ticketVocabInProgress,
    RESOLVED: d.ticketVocabResolved,
    CLOSED: d.ticketVocabClosed,
    SPAM: d.ticketVocabSpam,
  };
  return map[status] ?? status;
}

export function ticketPriorityLabel(d: Dictionary, priority: string): string {
  const map: Record<string, string> = {
    LOW: d.priorityVocabLow,
    NORMAL: d.priorityVocabNormal,
    HIGH: d.priorityVocabNormal,
    URGENT: d.priorityVocabUrgent,
  };
  return map[priority] ?? priority;
}

export function kbArticleStatusLabel(d: Dictionary, status: string): string {
  // The review ladder: DRAFT carries the standing statusDraft; PUBLISHED
  // renders the active-tense (the standing statusActive family); ARCHIVED
  // carries the standing statusArchived.
  const map: Record<string, string> = {
    DRAFT: d.statusDraft,
    PUBLISHED: d.statusActive,
    ARCHIVED: d.statusArchived,
  };
  return map[status] ?? status;
}

/**
 * PHASE-059 (W-167 — T-15, D-18): the 0194 job-ladder vocabulary's label
 * map (the archival register's own status ladder — QUEUED → RUNNING →
 * COMPLETED | FAILED | CANCELLED; the ticketStatusLabel contract:
 * unknown values pass verbatim).
 */
export function jobLadderStatusLabel(d: Dictionary, status: string): string {
  const map: Record<string, string> = {
    QUEUED: d.jobVocabQueued,
    RUNNING: d.jobVocabRunning,
    COMPLETED: d.jobVocabCompleted,
    FAILED: d.jobVocabFailed,
    CANCELLED: d.jobVocabCancelled,
  };
  return map[status] ?? status;
}

/**
 * PHASE-059 (W-168 — T-16, D-19): the tenant session-plane IP allowlist
 * error map — the board's own surface (the exact-match law's refusals
 * localized clearly; the lockout verdict carries the recovery note, the
 * zod floor names the malformed entry class). Unknown codes fall through
 * to the generic map.
 */
export function localizedTenancyIpError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "TENANT_IP_NOT_ALLOWED":
      return d.tenantIpAllowlistNotOnList;
    case "VALIDATION_ERROR":
      // The zod floor: a non-literal entry (CIDR included — never a
      // silent parse) or the >100-entry cap; the typed fieldErrors carry
      // the shape, the board renders the law's own wording.
      return d.tenantIpAllowlistErrShape;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}
