/**
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW, dated 2026-12-18) —
 * THE SANDBOX→PAID CONVERSION family's typed guards (the module error
 * law: every refusal a typed bilingual DomainError, never a string).
 */
import { DomainError } from "@erp/domain-core";

/**
 * The cutover act's typed refusal (409 — the dry-run's blockers read
 * honestly by the wizard, refused typed at the act: the conversion
 * NEVER proceeds past a blocked dry-run; the blockers list carries the
 * exact codes + numbers the dry-run resolved).
 */
export class SandboxConversionBlockedError extends DomainError {
  readonly blockers: ReadonlyArray<{ code: string; usage?: number; limitValue?: number }>;
  constructor(
    blockers: ReadonlyArray<{ code: string; usage?: number; limitValue?: number }>,
  ) {
    super(
      "platform/sandbox-conversion-blocked",
      "The sandbox conversion is blocked: the dry-run's pre-cutover checks failed / تحويل الصندوق المعزول محجوب: فشلت فحوصات ما قبل التحويل",
      { blockers },
    );
    this.blockers = blockers;
  }
}
