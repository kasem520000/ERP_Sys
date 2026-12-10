import { DomainError } from "@erp/domain-core";

/**
 * PHASE-059 (W-157 — T-05, CR-29/PL-13, dated 2026-12-10): THE QUOTA
 * ERROR FAMILY (D-05's own letter: «hard ceilings with clear
 * `quota_exceeded` errors (never silent degradation)») — the four canon
 * axes' typed refusals + the console's own floors.
 *
 * The 429 class (the tenant-rate-limiter + the API-key limiter
 * precedent): a quota ceiling is a resource limit, the Retry-After
 * semantics carry the window-reset ladder for the monthly axes (the
 * seconds to the window's end at the DB's own clock — never below 1);
 * the storage/documents axes carry no retry window (the ceiling lifts
 * only by the operator's config act — retryAfter 0, the honest
 * "upgrade or clean up" verdict, never a fabricated reset).
 */

/** The four canon axes (0194's own vocabulary). */
export type QuotaAxis =
  | "api_calls_monthly"
  | "report_runs_monthly"
  | "storage_bytes"
  | "document_count";

/** The axis + limit + used, rendered in every refusal's message — the
 * caller sees exactly which budget closed and how far it was exceeded. */
export interface QuotaFacts {
  readonly axis: QuotaAxis;
  readonly used: string | number;
  readonly limit: string | number;
  readonly overagePolicy: "BLOCK" | "WARN";
  readonly retryAfterSeconds?: number;
}

export class QuotaExceededError extends DomainError {
  constructor(facts: QuotaFacts) {
    super("platform/quota-exceeded", QuotaExceededError.messageOf(facts), {
      axis: facts.axis,
      used: String(facts.used),
      limit: String(facts.limit),
      overagePolicy: facts.overagePolicy,
      retryAfterSeconds: facts.retryAfterSeconds ?? 0,
    });
  }

  private static messageOf(facts: QuotaFacts): string {
    const retry =
      facts.retryAfterSeconds !== undefined && facts.retryAfterSeconds > 0
        ? `; the window resets in ${facts.retryAfterSeconds}s`
        : "";
    return `tenant quota exceeded on ${facts.axis}: ${facts.used} of ${facts.limit} (${facts.overagePolicy})${retry}`;
  }
}

/** The console's config validation floors (the operator act). */
export class QuotaConfigInvalidError extends DomainError {
  constructor(reason: string) {
    super("platform/quota-config-invalid", reason);
  }
}

/** The console's not-found (A7 parity). */
export class QuotaRowNotFoundError extends DomainError {
  constructor(tenantId: string) {
    super("platform/quota-row-not-found", `no quota row for tenant ${tenantId}`);
  }
}
