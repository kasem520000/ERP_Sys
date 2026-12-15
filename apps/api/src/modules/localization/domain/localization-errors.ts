import { DomainError } from "@erp/domain-core";

// PHASE-063 (W-244, dated 2026-12-15): the SeasonStatus import moved
// DOWN to the season-status leaf — THE EXTRACTION PRECEDENT (a cyclic
// need moves the shared responsibility down, DEPENDENCY_RULES §2.1).
// The W-236 edge errors → season-packs closed the cycle season-packs →
// umm-alqura → errors the depcruise gate caught at this wave's full
// local gates; importing the leaf breaks it with zero API change.
import type { SeasonStatus } from "./season-status";
import type { TafqeetCurrencyCode } from "./tafqeet-data";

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
 *
 * PHASE-063 (W-234 — T-04, D-04): the Tafqeet pair joins the family
 * — the LEGAL-ADJACENT narration service's own refusals (a malformed
 * amount and an unknown currency), the same fail-closed shape: a
 * cheque line is never a guessed or silently rounded wording.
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

/** PHASE-063 (W-234 — T-04, D-04): the Tafqeet input's shape is not a
 * narratable money amount — a malformed decimal string, a negative
 * amount (a cheque narration never renders a minus — the Saudi
 * business-standard refusal, disclosed), a magnitude beyond the
 * shipped grammar's ceiling (twelve integer digits — never an
 * invented تريليون), a precision finer than the currency's minor
 * grid (a sub-halala string — never a SILENTLY ROUNDED legal line:
 * the caller rounds at the money boundary, never the narrator), or a
 * fraction on the integer-only pure-number form — the validation
 * floor; never a guessed or rounded wording. */
export class TafqeetInputInvalidError extends DomainError {
  constructor(details: {
    reason:
      | "MALFORMED_AMOUNT_STRING"
      | "NEGATIVE_AMOUNT_REFUSED"
      | "BEYOND_SHIPPED_GRAMMAR_RANGE"
      | "PRECISION_BEYOND_CURRENCY_MINOR_UNIT"
      | "FRACTION_NOT_SUPPORTED";
    amount: string;
    currency?: TafqeetCurrencyCode;
  }) {
    const guidance: Record<typeof details.reason, string> = {
      MALFORMED_AMOUNT_STRING: "pass a plain decimal string like 1234.56 (digits and at most one point; a canonical string, never exponent or localized forms)",
      NEGATIVE_AMOUNT_REFUSED: "a legal money narration never renders a negative — pass the absolute amount or refuse at the document boundary",
      BEYOND_SHIPPED_GRAMMAR_RANGE: "the shipped grammar narrates at most twelve integer digits (999,999,999,999) — larger magnitudes are a typed refusal, never an invented scale word",
      PRECISION_BEYOND_CURRENCY_MINOR_UNIT: "the amount carries more fraction digits than the currency's minor grid — round at the money boundary; the narrator never silently rounds a legal line",
      FRACTION_NOT_SUPPORTED: "the pure-number form narrates integers only — the money form (tafqeetMoney) is the fraction path",
    };
    super(
      "TAFQEET_INPUT_INVALID",
      `Tafqeet narration refused (${details.amount}${details.currency ? ` ${details.currency}` : ""}): ${details.reason} — ${guidance[details.reason]}`,
      details,
    );
  }
}

/** PHASE-063 (W-234 — T-04, D-04): the currency code is not in the
 * shipped currency-unit map — the extensible data row must exist
 * before the grammar applies (a narration is never guessed for an
 * unmapped currency). */
export class TafqeetCurrencyUnknownError extends DomainError {
  constructor(details: { currency: string; supported: readonly TafqeetCurrencyCode[] }) {
    super(
      "TAFQEET_CURRENCY_UNKNOWN",
      `Tafqeet narration refused: ${details.currency} is not in the shipped currency-unit map — supported: ${details.supported.join(", ")}; ` +
        `add the currency's data row (D-04: the map is extensible data, never a guessed unit)`,
      details,
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-063 (W-236 — T-06, D-05): the season-packs family's typed errors —
// the seasonal register's validation floor + the lifecycle gate + the
// two engine-consumption refusals (the same typed fail-closed shape the
// family has carried since W-231; the family's routes are the 063
// service waves' own — the seasons CRUD + the demand profiles + the
// budget materialize + the shift apply, all under
// localization.seasons.manage).
// ---------------------------------------------------------------------------

/** A season pack's shape is not a registrable window (a bad kind, a
 * malformed/inverted window, a bad name length, a bad template
 * payload) or a demand profile's shape is not a registrable uplift —
 * the validation floor; never a guessed season. */
export class SeasonPackInvalidError extends DomainError {
  constructor(reason: string) {
    super("SEASON_PACK_INVALID", `Season pack refused: ${reason}`, { reason });
  }
}

/** The pack id does not resolve (foreign/unknown ids are 404-shaped —
 * A7: RLS makes them indistinguishable). */
export class SeasonPackNotFoundError extends DomainError {
  constructor(packId: string) {
    super("SEASON_PACK_NOT_FOUND", `Season pack not found: ${packId}`, { packId });
  }
}

/** The requested lifecycle move is not one of the frozen transitions
 * (draft → active → archived; the audited moves only). */
export class SeasonPackStateError extends DomainError {
  constructor(details: { packId: string; from: SeasonStatus; to: SeasonStatus }) {
    super(
      "SEASON_PACK_STATE_INVALID",
      `Season pack ${details.packId}: the move ${details.from} → ${details.to} is not a legal transition (draft → active → archived, the frozen machine)`,
      details,
    );
  }
}

/** The seasonal budget template cannot be materialized into the target
 * fiscal year (no period overlaps the pack window, or the window
 * covers no day of the year) — the honest refusal; never a silently
 * empty budget. */
export class SeasonBudgetWindowError extends DomainError {
  constructor(details: {
    packId: string;
    fiscalYearId: string;
    windowStart: string;
    windowEnd: string;
    reason: "NO_OVERLAPPING_PERIOD";
  }) {
    super(
      "SEASON_BUDGET_WINDOW_OUT_OF_YEAR",
      `Season budget refused: the pack window ${details.windowStart}…${details.windowEnd} overlaps no period of fiscal year ${details.fiscalYearId} — pick the fiscal year the season falls in; never a silently empty budget`,
      details,
    );
  }
}

/** The seasonal shift pattern is not a payload the 045 roster engine
 * applies (not exactly 7 entries, a bad shift id, or the pack window
 * exceeds the engine's rotation horizon cap) — the engine's own
 * validation surfaced as the season family's typed refusal; the
 * engine itself stays the single roster authority. */
export class SeasonShiftPatternError extends DomainError {
  constructor(reason: string) {
    super("SEASON_SHIFT_PATTERN_INVALID", `Seasonal shift pattern refused: ${reason}`, { reason });
  }
}

// ---------------------------------------------------------------------------
// PHASE-063 (W-238 — T-08, D-06 + D-07): the Islamic-finance family's
// typed errors — the murabaha/tawarruq pack's validation floor + the
// frozen lifecycle gate + THE SoD REFUSAL (the phase doc's own law:
// creator ≠ poster — the creator never posts what they authored).
// The family's two 0231-seeded keys are consumed at the routes (the
// authoring plane vs the SoD poster key); the service floor below is
// the SECOND separation — the register's own created_by stamp.
// ---------------------------------------------------------------------------

/** A product template or contract or settlement input is not a
 * registrable shape (a bad structure, a colliding code/contract_no, a
 * malformed amount, an unknown account/partner ref, a bad schedule
 * bound) — the validation floor; never a guessed instrument. */
export class IslamicFinanceInvalidError extends DomainError {
  constructor(reason: string) {
    super("ISLAMIC_FINANCE_INVALID", `Islamic finance refused: ${reason}`, { reason });
  }
}

/** The instrument id does not resolve (foreign/unknown ids are
 * 404-shaped — A7: RLS makes them indistinguishable). */
export class IslamicFinanceNotFoundError extends DomainError {
  constructor(kind: "product" | "contract" | "installment", id: string) {
    super(
      "ISLAMIC_FINANCE_NOT_FOUND",
      `Islamic finance ${kind} not found: ${id}`,
      { kind, id },
    );
  }
}

/** The requested lifecycle move is not one of the frozen transitions
 * (the posting act is the ONLY draft → active entry; the settle act
 * the only active → completed entry; the draft abort the only
 * cancellation — an ACTIVE contract's journals reverse through the
 * standing engine, never a register flip). */
export class IslamicFinanceStateError extends DomainError {
  constructor(details: {
    contractId?: string;
    productId?: string;
    from: string;
    to: string;
  }) {
    super(
      "ISLAMIC_FINANCE_STATE_INVALID",
      `Islamic finance ${details.contractId !== undefined ? `contract ${details.contractId}` : `product ${details.productId}`}: the move ${details.from} → ${details.to} is not a legal transition (the posting act is the only draft → active entry; an active contract's journals reverse through the standing engine — the reversals-only undo law)`,
      details,
    );
  }
}

/** THE SoD REFUSAL (the phase doc's own law: creator ≠ poster): the
 * posting act is refused for the contract's OWN AUTHOR — the creator
 * never posts what they authored, with ZERO residue (no journal row,
 * the contract stays draft). The permission plane's second key
 * (localization.islamic-finance.post — an accountant posting an
 * owner-authored contract is exactly the SoD shape) is the first
 * separation; this register floor is the second. */
export class IslamicFinanceSodError extends DomainError {
  constructor(details: { contractId: string; createdBy: string; actorId: string }) {
    super(
      "ISLAMIC_FINANCE_SOD_REFUSED",
      `Islamic finance posting refused (separation of duties): contract ${details.contractId} was authored by ${details.createdBy} — the creator never posts what they authored (a different poster holding localization.islamic-finance.post must post it)`,
      details,
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-063 (W-240 — T-10, D-08 + DF-06/IN-05): the JoFotara (Jordan)
// e-invoicing family's typed errors — THE ZATCA GATE DISCIPLINE
// (stub-until-verified, fail-closed, typed REQUIRES_VERIFICATION
// errors; no live clearance calls, no tables, no real credentials
// ever in the repo — the 037 pattern followed exactly, the 054
// no-fabrication law). Both codes ride the error filter's 422
// fall-through default BY DESIGN (the family's documented
// validation/fail-closed path).
// ---------------------------------------------------------------------------

/** THE GATE REFUSAL — the stub's explicit REQUIRES_VERIFICATION error
 * failing CLOSED on ANY clearance attempt (submit · validate ·
 * status): the operation names itself, the unmet gate items ride the
 * typed payload verbatim, and the documented integration path points
 * the owner at the on-site act (the TestFlight-class law: the
 * credentials/endpoint are the owner's on-site configuration, never
 * in the repo). Never a partial submission, never a guessed wire
 * format, never a fabricated authority interaction. */
export class JofotaraRequiresVerificationError extends DomainError {
  constructor(details: { operation: string; unmetGateItems: readonly string[] }) {
    super(
      "JOFOTARA_REQUIRES_VERIFICATION",
      `the JoFotara (Jordan e-invoicing) ${details.operation} is refused: the adapter is the documented STUB — the regime's verification gate is NOT passed — the unmet items are ${details.unmetGateItems.join("; ")} ` +
        `(the ZATCA GATE discipline: stub-until-verified, fail-closed, no live clearance calls until the owner-driven verification lift against the verified published JoFotara documentation)`,
      { operation: details.operation, unmetGateItems: details.unmetGateItems },
    );
  }
}

/** The draft generation's validation floor — the source's shape is
 * not a well-formed draft (a bad number/date/currency/amount shape,
 * an empty required fact, a counter below its floor, an empty line
 * set): never a guessed or silently-repaired draft payload. */
export class JofotaraDraftInvalidError extends DomainError {
  constructor(reason: string) {
    super("JOFOTARA_DRAFT_INVALID", `JoFotara draft refused: ${reason}`, { reason });
  }
}
