/**
 * PHASE-063 (W-236 — T-06, D-05 + DF-02): THE SEASON PACKS DOMAIN — the
 * pure shape laws of the seasonal register (Ramadan/Hajj/Eid/custom):
 *
 * - THE KIND/WINDOW LAW: a pack is a named Gregorian window of one of
 *   the four kinds; the fiscal machinery stays Gregorian (the phase
 *   doc's own out-of-scope law — no second fiscal-calendar engine),
 *   and the Hijri DERIVATION of a season window is a SUGGESTION the
 *   Umm al-Qura service computes (never fabricated: the single source
 *   is hijriMonthBounds over the shipped tabular table — Ramadan is
 *   the whole month 9, Eid al-Fitr is the three feast days of Shawwal
 *   (month 10, days 1–3), the Hajj season is the first thirteen days
 *   of Dhul-Hijjah (month 12, days 1–13 — the rites plus Eid
 *   al-Adha); a `custom` window is never derived — the owner types
 *   it). The derived window rides the REQUIRES_VERIFICATION
 *   disclosure of its source (the tabular approximation can diverge
 *   from official moon-sighting announcements near month boundaries —
 *   D-03's own law).
 * - THE TEMPLATE LAW: budget_template + shift_pattern are PAYLOADS
 *   the EXISTING engines consume — never parallel engines. The budget
 *   template is the ACCOUNTS-scope seasonal amount set the EXISTING
 *   budgeting planes materialize (a DRAFT budget + its grid through
 *   the existing services); the shift pattern is the WEEKLY rotation
 *   payload the 045 roster engine applies verbatim (seven entries,
 *   Monday…Sunday, a shift-template id or null = a rostered day off).
 * - THE LIFECYCLE: draft → active → archived (the audited moves; an
 *   active pack whose window covers the day is the one whose demand
 *   profiles feed the 043 engine).
 */
import type { SeasonStatus } from "./season-status";
import { hijriMonthBounds, toGregorian } from "./umm-alqura";

/** The season kinds (the 0229 CHECK re-expressed at the seam). */
export const SEASON_KINDS = ["ramadan", "hajj", "eid", "custom"] as const;
export type SeasonKind = (typeof SEASON_KINDS)[number];

/** The pack lifecycle (the 0229 CHECK re-expressed) — PHASE-063
 * (W-244, dated 2026-12-15): the vocabulary itself moved DOWN to the
 * season-status leaf (THE EXTRACTION PRECEDENT — a cyclic need moves
 * the shared responsibility down, DEPENDENCY_RULES §2.1; the W-236
 * errors-edge cycle the depcruise gate caught at this wave's full
 * local gates); re-exported here so this module's own API surface
 * stays UNCHANGED — the ONE definition of the union lives in the
 * leaf, never duplicated. */
export { SEASON_STATUSES, type SeasonStatus } from "./season-status";

/** The legal lifecycle transitions (the pack's own frozen machine). */
export const SEASON_TRANSITIONS: Readonly<Record<SeasonStatus, readonly SeasonStatus[]>> =
  Object.freeze({
    draft: ["active"],
    active: ["archived"],
    archived: [],
  });

/** The feature flag of the whole season family (W-230's closed-catalog
 * registration, CONSUMED here — never re-registered). */
export const SEASONS_FEATURE_FLAG = "localization.seasons";

/** One budget-template line: a season amount for ONE account (money,
 * non-negative, ≤ 4dp — the money-decimals law; the materialize seam
 * spreads it over the fiscal periods that overlap the pack window). */
export interface SeasonBudgetTemplateLine {
  readonly accountId: string;
  readonly amount: string;
}

/** The budget_template payload's shape (the 0229 jsonb object CHECK
 * re-expressed at the seam): a bounded ACCOUNTS-scope amount set. */
export interface SeasonBudgetTemplate {
  readonly lines: readonly SeasonBudgetTemplateLine[];
}

/** The weekly shift pattern the 045 roster engine applies — EXACTLY
 * seven entries, Monday…Sunday (ISO weekday order), each a shift
 * TEMPLATE id or null (a rostered day off). The engine's own
 * applyRotation contract verbatim (ShiftService's law). */
export type SeasonShiftPattern = readonly (string | null)[];

/** The honest ceilings: a seasonal budget template carries at most
 * 2,000 account lines; the pattern is exactly 7 entries (the roster
 * engine's own law, re-expressed for the seam's refusal message). */
export const SEASON_BUDGET_TEMPLATE_MAX_LINES = 2_000;
export const SEASON_SHIFT_PATTERN_LENGTH = 7;

/** The ISO date shape (the 0229 date columns re-expressed). */
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** A uuid shape (the FK floors at the seam — zod's uuid() is the HTTP
 * edge's own floor; the domain re-expresses the same shape). */
const UUID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
/** Money, non-negative, at most 4dp (ADR-0009). */
const MONEY_RE = /^\d+(\.\d{1,4})?$/;

/** True when a value is a real ISO calendar date (YYYY-MM-DD) — the
 * UTC round-trip check (a rolled-over date like 2026-02-30 is NOT a
 * calendar date; the Umm al-Qura service's own parseIso discipline). */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return (
    parsed.getUTCFullYear() === Number.parseInt(value.slice(0, 4), 10) &&
    parsed.getUTCMonth() === Number.parseInt(value.slice(5, 7), 10) - 1 &&
    parsed.getUTCDate() === Number.parseInt(value.slice(8, 10), 10)
  );
}

/** True when a value is a uuid-shaped string. */
export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/** True when a value is a non-negative money string at most 4dp. */
export function isMoney(value: string): boolean {
  return MONEY_RE.test(value);
}

/** The derivation's REQUIRES_VERIFICATION disclosure — the single
 * source's own honesty, carried with every derived window (D-03). */
export interface SeasonWindowDerivation {
  readonly kind: SeasonKind;
  readonly ah: number;
  readonly startIso: string;
  readonly endIso: string;
  readonly lengthDays: number;
  readonly source: "umm-alqura-tabular";
  readonly hijriMonth: {
    readonly ah: number;
    readonly month: number;
    readonly nameEn: string;
    readonly nameAr: string;
  };
  readonly requiresVerification: true;
  readonly noteEn: string;
  readonly noteAr: string;
}

/**
 * THE HIJRI SEASON-WINDOW DERIVATION (the Umm al-Qura service is the
 * SINGLE SOURCE — never fabricated season data): the Gregorian window
 * of one named season in one Hijri year, computed from the shipped
 * tabular table through hijriMonthBounds. A `custom` kind is never
 * derived (the owner types the window); an AH outside the shipped
 * 1340–1500 range surfaces the service's own typed refusal (never a
 * fabricated window). The derivation carries the
 * REQUIRES_VERIFICATION disclosure verbatim (the tabular
 * approximation can diverge near month boundaries — verify against
 * the official Umm al-Qura source before locking a window).
 */
export function deriveSeasonWindow(input: { kind: SeasonKind; ah: number }): SeasonWindowDerivation {
  if (input.kind === "custom") {
    throw new Error(
      "deriveSeasonWindow: a custom season window is never derived — the owner types it",
    );
  }
  // Ramadan: the WHOLE month 9. Eid (al-Fitr): Shawwal days 1–3.
  // Hajj: Dhul-Hijjah days 1–13 (the rites plus Eid al-Adha).
  const month = input.kind === "ramadan" ? 9 : input.kind === "eid" ? 10 : 12;
  const bounds = hijriMonthBounds(input.ah, month);
  const endDay = input.kind === "ramadan" ? bounds.lengthDays : input.kind === "eid" ? 3 : 13;
  const start = toGregorian({ ah: input.ah, month, day: 1 }).gregorian.iso;
  const end = toGregorian({ ah: input.ah, month, day: endDay }).gregorian.iso;
  return {
    kind: input.kind,
    ah: input.ah,
    startIso: start,
    endIso: end,
    lengthDays:
      (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000 +
      1,
    source: "umm-alqura-tabular",
    hijriMonth: {
      ah: input.ah,
      month,
      nameEn: bounds.monthNameEn,
      nameAr: bounds.monthNameAr,
    },
    requiresVerification: true,
    noteEn:
      "Derived from the shipped Umm al-Qura tabular table (hijriMonthBounds) — a tabular approximation that can diverge from official moon-sighting announcements near month boundaries; verify against the official source before locking the window.",
    noteAr:
      "مشتق من جدول أم القرى الجدولي المشحون (hijriMonthBounds) — تقديرٌ جدولي قد يختلف عن إعلانات رؤية الهلال الرسمية قرب حدود الشهور؛ تحقّق من المصدر الرسمي قبل تثبيت النافذة.",
  };
}
