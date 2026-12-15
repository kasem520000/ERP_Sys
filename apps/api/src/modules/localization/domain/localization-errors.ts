import { DomainError } from "@erp/domain-core";

/**
 * PHASE-063 (W-231 — T-01, D-03): the localization family's typed
 * errors — the verification-discipline refusals (the statutory-errors
 * precedent's own shape: typed fail-closed refusals, never guessed
 * data). Both codes ride the error filter's 422 fall-through default
 * BY DESIGN (the documented path for validation/fail-closed families —
 * no import needed; the localization family has no route this wave,
 * ROUTE_PERMISSIONS stays 1,742 keys-seed-first).
 *
 * PHASE-063 (W-233 — T-03, D-11): the prayer-times pair joins the
 * family — the pure computed hint service's own refusals (a
 * malformed input and the polar-geometry refusal), the same
 * fail-closed shape: hints only, never a guessed time.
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

/** PHASE-063 (W-233 — T-03, D-11): the prayer-times input's shape is
 * not computable (a non-integer part, a non-calendar date like
 * 2026-02-30, a year outside the shipped 1900–2200 computation
 * range, a latitude/longitude/UTC-offset outside its floor, an
 * out-of-range minute-of-day at the next-prayer selection) — the
 * validation floor; never a computed guess. */
export class PrayerTimesInputInvalidError extends DomainError {
  constructor(details: { reason: string }) {
    super("PRAYER_TIMES_INPUT_INVALID", `Prayer-times computation refused: ${details.reason}`, details);
  }
}

/** PHASE-063 (W-233 — T-03, D-11): the day's geometry cannot deliver
 * one of the six times at the location (the polar day/night class —
 * the sun never reaches the required depression, or an event leaves
 * the day window, or the rounded schedule order breaks) — the typed
 * fail-closed refusal carrying the official-source pointer, never a
 * guessed or wrap-around time. */
export class PrayerTimesNotComputableError extends DomainError {
  constructor(details: {
    year: number;
    month: number;
    day: number;
    latitude: number;
    longitude: number;
    prayer: "FAJR" | "SHUROOQ" | "DHUHR" | "ASR" | "MAGHRIB" | "ISHA";
    reason: "SUN_NEVER_REACHES_REQUIRED_ALTITUDE_OR_LEAVES_THE_DAY_WINDOW" | "SCHEDULE_ORDER_BROKEN_AT_THIS_LOCATION_OR_DATE";
    officialSourceUrl: string;
  }) {
    super(
      "PRAYER_TIMES_NOT_COMPUTABLE",
      `Prayer-times computation refused (${details.prayer}, ${details.year}-${String(details.month).padStart(2, "0")}-${String(details.day).padStart(2, "0")} at ${details.latitude}, ${details.longitude}): ` +
        `${details.reason} — REQUIRES_VERIFICATION: this disclosed approximation never guesses or wraps a time it cannot compute; ` +
        `verify the day against the official prayer-times source: ${details.officialSourceUrl}`,
      details,
    );
  }
}
