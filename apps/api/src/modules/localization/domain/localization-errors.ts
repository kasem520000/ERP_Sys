import { DomainError } from "@erp/domain-core";

/**
 * PHASE-063 (W-231 — T-01, D-03): the localization family's typed
 * errors — the verification-discipline refusals (the statutory-errors
 * precedent's own shape: typed fail-closed refusals, never guessed
 * data). Both codes ride the error filter's 422 fall-through default
 * BY DESIGN (the documented path for validation/fail-closed families —
 * no import needed; the localization family has no route this wave,
 * ROUTE_PERMISSIONS stays 1,742 keys-seed-first).
 */

/** The input's shape is not a convertible date (a malformed Gregorian
 * ISO, a non-calendar date like 2021-02-30, a Hijri month outside
 * 1…12, a day beyond the table's own month length, a non-integer
 * part) — the validation floor; never a guessed conversion. */
export class HijriDateInvalidError extends DomainError {
  constructor(details: { reason: string }) {
    super("UMM_ALQURA_INPUT_INVALID", `Umm al-Qura conversion refused: ${details.reason}`, details);
  }
}

/** The REQUIRES_VERIFICATION range refusal — the date falls OUTSIDE
 * the shipped tabular range and the service NEVER extrapolates beyond
 * it (the master plan's own law: the approximation's honesty is
 * bounded by the table; a date the table does not cover is a typed
 * refusal carrying the shipped range and the official-source pointer,
 * never a silently extrapolated conversion). */
export class UmmAlQuraOutsideShippedTableError extends DomainError {
  constructor(details: {
    direction: "GREGORIAN_TO_HIJRI" | "HIJRI_TO_GREGORIAN";
    requested: string;
    shippedRange: {
      readonly firstHijri: string;
      readonly lastHijri: string;
      readonly firstGregorian: string;
      readonly lastGregorian: string;
    };
    officialSourceUrl: string;
  }) {
    super(
      "UMM_ALQURA_OUTSIDE_SHIPPED_TABLE",
      `Umm al-Qura conversion refused (${details.direction}): ${details.requested} is outside the shipped tabular range ` +
        `${details.shippedRange.firstHijri} … ${details.shippedRange.lastHijri} AH ` +
        `(${details.shippedRange.firstGregorian} … ${details.shippedRange.lastGregorian} Gregorian) — ` +
        `REQUIRES_VERIFICATION: this pure service never extrapolates beyond its shipped table; ` +
        `verify the date against the official Umm al-Qura calendar source: ${details.officialSourceUrl}`,
      details,
    );
  }
}
