import { DomainError } from "@erp/domain-core";

/**
 * PHASE-056 (W-104 — T-09, D-10, dated 2026-12-06): the commerce-connection
 * lifecycle's typed refusal family (the payment-link errors' own shape). The
 * statuses ride the ERROR_MODEL filter (404 not-founds with A7 parity —
 * unknown == foreign ids, never an existence disclosure; 409 lifecycle
 * conflicts; the 422 validation default).
 */

/** The connection does not resolve — 404, no oracle (A7 parity). */
export class CommerceConnectionNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "COMMERCE_CONNECTION_NOT_FOUND",
      `commerce channel connection ${id} not found (A7 parity — unknown and foreign ids render identically)`,
      {
        id,
        bilingual: {
          ar: `اتصال قناة التجارة ${id} غير موجود`,
          en: `commerce channel connection ${id} not found`,
        },
      },
    );
  }
}

/** The platform is not in the 0166 ladder — 422 (the four the canon names). */
export class CommercePlatformInvalidError extends DomainError {
  constructor(platform: string) {
    super(
      "COMMERCE_PLATFORM_INVALID",
      `platform "${platform}" is not one of salla/zid/shopify/woocommerce (the 0166 platform ladder)`,
      {
        platform,
        bilingual: {
          ar: `المنصة «${platform}» ليست إحدى salla/zid/shopify/woocommerce`,
          en: `platform "${platform}" is not one of salla/zid/shopify/woocommerce`,
        },
      },
    );
  }
}

/** The store URL breaks the https floor — 422 (the 0166 CHECK shape). */
export class CommerceStoreUrlInvalidError extends DomainError {
  constructor(storeUrl: string, platform: string) {
    super(
      "COMMERCE_STORE_URL_INVALID",
      `store URL "${storeUrl}" must be an https URL (the 0166 shape floor; platform "${platform}" requires the store's own https origin)`,
      {
        storeUrl,
        platform,
        bilingual: {
          ar: `رابط المتجر «${storeUrl}» يجب أن يكون https (متطلب النموذج)`,
          en: `store URL "${storeUrl}" must be an https URL`,
        },
      },
    );
  }
}

/** The OAuth exchange was refused by the platform — 422 (fail-closed). */
export class CommerceOAuthExchangeFailedError extends DomainError {
  constructor(platform: string, detail: string) {
    super(
      "COMMERCE_OAUTH_EXCHANGE_FAILED",
      `the ${platform} OAuth exchange was refused (${detail}) — the connection is NOT created (fail-closed, zero partial writes)`,
      {
        platform,
        detail,
        bilingual: {
          ar: `رفضت منصة ${platform} عملية تبادل الرمز (${detail}) — لم يُنشأ الاتصال`,
          en: `the ${platform} OAuth exchange was refused (${detail}) — the connection is NOT created`,
        },
      },
    );
  }
}

/**
 * The platform's tokens cannot be refreshed — 409 (the honest per-platform
 * reading: Shopify's offline access tokens do not expire (no refresh token
 * exists — the documented offline access shape); WooCommerce's admin-created
 * consumer keys do not expire either (the documented key shape). Both ride
 * the re-connect path (a fresh code exchange / new keys), never a fabricated
 * refresh).
 */
export class CommerceRefreshUnsupportedError extends DomainError {
  constructor(platform: string, reason: string) {
    super(
      "COMMERCE_REFRESH_UNSUPPORTED",
      `platform "${platform}" tokens are not refreshable (${reason}) — re-connect instead (the documented shape)`,
      {
        platform,
        reason,
        bilingual: {
          ar: `رموز منصة «${platform}» غير قابلة للتجديد (${reason}) — أعد الربط بدلاً من ذلك`,
          en: `platform "${platform}" tokens are not refreshable (${reason}) — re-connect instead`,
        },
      },
    );
  }
}

/** The lifecycle refuses the transition — 409 (the 0166 ladder's floors). */
export class CommerceConnectionLifecycleConflictError extends DomainError {
  constructor(id: string, status: string, act: string) {
    super(
      "COMMERCE_CONNECTION_LIFECYCLE_CONFLICT",
      `connection ${id} is ${status} — ${act} refused (the 0166 lifecycle ladder)`,
      {
        id,
        status,
        act,
        bilingual: {
          ar: `الاتصال ${id} في حالة ${status} — رُفض ${act}`,
          en: `connection ${id} is ${status} — ${act} refused`,
        },
      },
    );
  }
}
