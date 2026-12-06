import { DomainError } from "@erp/domain-core";

/**
 * PHASE-056 (W-105 — T-10, D-11, dated 2026-12-06): the store-order
 * staging's typed refusal family (the commerce-connection errors' own
 * shape). The statuses ride the ERROR_MODEL filter (404 not-founds with
 * A7 parity; 409 lifecycle conflicts; the 422 validation default).
 */

/** The staged order does not resolve — 404, no oracle (A7 parity). */
export class StagedOrderNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "STAGED_ORDER_NOT_FOUND",
      `staged store order ${id} not found (A7 parity — unknown and foreign ids render identically)`,
      {
        id,
        bilingual: {
          ar: `طلب المتجر ${id} غير موجود`,
          en: `staged store order ${id} not found`,
        },
      },
    );
  }
}

/**
 * THE NEVER-AUTO-POST FLOOR (D-11's law): the mapping to a sales-invoice
 * DRAFT refuses on a REVIEW row — an unmatched SKU lands in the review
 * queue and the mapping REFUSES until a human decides — 409.
 */
export class StagingReviewRefusalError extends DomainError {
  constructor(id: string, unmatchedSkus: readonly string[]) {
    super(
      "STAGING_REVIEW_REFUSED",
      `staged order ${id} is in REVIEW — the mapping refuses until a human resolves every unmatched line (never auto-post; the unmatched SKUs: ${unmatchedSkus.join(", ") || "(none recorded)"})`,
      {
        id,
        unmatchedSkus,
        bilingual: {
          ar: `الطلب ${id} في قائمة المراجعة — يُرفض الترحيل حتى يحسم المستخدم كل بند غير مطابق`,
          en: `staged order ${id} is in REVIEW — the mapping refuses until a human resolves every unmatched line`,
        },
      },
    );
  }
}

/** A CONFLICT row refuses the mapping — the SERVER-DECISION policy (ADR-0012). */
export class StagingConflictRefusalError extends DomainError {
  constructor(id: string) {
    super(
      "STAGING_CONFLICT_REFUSED",
      `staged order ${id} is in CONFLICT — a re-import's financial fields differ; resolve the conflict before any mapping (ADR-0012, never last-write-wins)`,
      {
        id,
        bilingual: {
          ar: `الطلب ${id} في حالة تعارض — حُسم التعارض قبل أي ترحيل`,
          en: `staged order ${id} is in CONFLICT — resolve the conflict before any mapping`,
        },
      },
    );
  }
}

/** The human match resolution is malformed — 422 (fail-closed). */
export class StagingResolutionInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "STAGING_RESOLUTION_INVALID",
      `the match resolution is invalid (${detail}) — every unmatched line needs exactly one item id`,
      {
        detail,
        bilingual: {
          ar: `قرار المطابقة غير صالح (${detail})`,
          en: `the match resolution is invalid (${detail})`,
        },
      },
    );
  }
}

/** The draft mapping's currency floor — 422 (a human-provided rate). */
export class StagingCurrencyRateRequiredError extends DomainError {
  constructor(currencyCode: string, base: string) {
    super(
      "STAGING_CURRENCY_RATE_REQUIRED",
      `the staged order is in ${currencyCode} but the base is ${base} — the draft mapping requires the operator's exchange rate (a human decision, never a guessed rate)`,
      {
        currencyCode,
        base,
        bilingual: {
          ar: `الطلب بعملة ${currencyCode} والأساس ${base} — يلزم سعر صرف من المستخدم`,
          en: `the staged order is in ${currencyCode} but the base is ${base} — an operator-provided exchange rate is required`,
        },
      },
    );
  }
}
