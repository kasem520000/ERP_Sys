/**
 * PHASE-063 (W-231 — T-01, D-03, dated 2026-12-15): THE UMM AL-QURA
 * CONVERSION SERVICE — Gregorian↔Hijri on the shipped tabular data
 * (umm-alqura-data.ts), PURE (no clock, no locale, no store, no
 * table — the DB chain stays 231; the fiscal periods stay Gregorian
 * per D-02: Hijri is display + filtering + closing notes ONLY, never
 * a second fiscal engine).
 *
 * THE THREE HONESTY MECHANISMS (the phase doc's own law):
 *
 * 1. THE SHIPPED TABLE IS THE ONLY AUTHORITY — the service reads the
 *    committed month-start rows; it never computes a Hijri date at
 *    runtime (the construction module's CIVIL day-number plumbing
 *    below is Gregorian math, never Hijri math — the Hijri knowledge
 *    is 100% table).
 *
 * 2. THE REQUIRES_VERIFICATION EDGE MARKERS — every month-boundary
 *    day (the 1st and the last day of each Hijri month) converts
 *    with an explicit marker carrying the official Umm al-Qura
 *    calendar source link: the tabular approximation diverges from
 *    the official moon-sighting announcements near month boundaries
 *    (D-03), so the marker surfaces BEFORE any fiscal action could
 *    rely on an unmarked edge date.
 *
 * 3. THE TYPED RANGE REFUSAL — a date outside the shipped range is
 *    NEVER extrapolated: both directions throw the typed
 *    UmmAlQuraOutsideShippedTableError carrying the shipped range
 *    and the official-source pointer (the GATE discipline's
 *    fail-closed shape).
 *
 * THE IN-PRODUCT OFFICIAL-SOURCE SURFACE — the link rides every edge
 *    marker and every range refusal (the payload the W-232
 *    dual-calendar rendering and the settings/help surfaces render),
 *    and ummAlQuraCalendarInfo() exposes the same pointer as API
 *    metadata (the table's range + provenance + source) for the
 *    in-product informational surfaces. NO route this wave: the
 *    master plan's W-231 entry adds none (ROUTE_PERMISSIONS stays
 *    1,742 keys-seed-first; the localization family's surfaces ride
 *    the later web waves).
 */

import { HijriDateInvalidError, UmmAlQuraOutsideShippedTableError } from "./localization-errors";
import {
  HIJRI_MONTH_NAMES,
  UMM_ALQURA_END_EXCLUSIVE_ISO,
  UMM_ALQURA_MONTH_STARTS,
  UMM_ALQURA_OFFICIAL_SOURCE,
  UMM_ALQURA_TABLE_FIRST_AH,
  UMM_ALQURA_TABLE_LAST_AH,
  UMM_ALQURA_TABLE_VERSION,
  type UmmAlQuraOfficialSource,
} from "./umm-alqura-data";
import { civilFromDays, daysFromCivil, floorDiv, isoFromDays } from "./umm-alqura-construction";

// -- the table index (built once, pure, from the shipped data) ---------------------

const MONTH_COUNT = UMM_ALQURA_MONTH_STARTS.length * 12;

/** The day numbers of the 1,932 covered month starts (ascending). */
const MONTH_START_DNS: readonly number[] = UMM_ALQURA_MONTH_STARTS.flatMap((row) =>
  row.map((iso) => {
    const parsed = parseIso(iso);
    // The shipped table's own rows are generator output (the suite
    // proves it) — a malformed row here is a corrupted data file, the
    // module-load crash is the loud, honest failure.
    if (parsed === null) {
      throw new Error(`umm-alqura-data.ts: malformed month-start row ${iso}`);
    }
    return daysFromCivil(parsed.year, parsed.month, parsed.day);
  }),
);

/** The first covered Gregorian day (1 Muharram 1340 AH). */
const FIRST_DN = MONTH_START_DNS[0] ?? 0;
/** The day AFTER the last covered day (the shipped table's own
 * end sentinel, parsed from the data file — 1 Muharram 1501 AH). */
const END_EXCLUSIVE_DN = (() => {
  const parsed = parseIsoRaw(UMM_ALQURA_END_EXCLUSIVE_ISO);
  if (parsed === null) {
    throw new Error(
      `umm-alqura-data.ts: malformed end sentinel ${UMM_ALQURA_END_EXCLUSIVE_ISO}`,
    );
  }
  return daysFromCivil(parsed.year, parsed.month, parsed.day);
})();
/** The last covered Gregorian day (29 Dhu al-Hijjah 1500 AH). */
const LAST_DN = END_EXCLUSIVE_DN - 1;

// -- the public types --------------------------------------------------------------

/** A Hijri date with the canonical month names. */
export interface HijriDate {
  readonly ah: number;
  readonly month: number;
  readonly day: number;
  readonly monthNameEn: string;
  readonly monthNameAr: string;
}

/** A Gregorian date (the ISO canonical form). */
export interface GregorianDate {
  readonly iso: string;
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** The REQUIRES_VERIFICATION marker — travels with every
 * month-boundary day's conversion, carrying the official source
 * link (the in-product surface the phase doc mandates). */
export interface UmmAlQuraEdgeMarker {
  readonly requiresVerification: true;
  readonly reason: "MONTH_BOUNDARY";
  readonly officialSource: UmmAlQuraOfficialSource;
}

/** The Gregorian→Hijri conversion result. */
export interface HijriConversionResult {
  readonly hijri: HijriDate;
  readonly edgeMarker: UmmAlQuraEdgeMarker | null;
}

/** The Hijri→Gregorian conversion result. */
export interface GregorianConversionResult {
  readonly gregorian: GregorianDate;
  readonly edgeMarker: UmmAlQuraEdgeMarker | null;
}

/** A covered Hijri month's Gregorian window (the W-232 handoff:
 * the Hijri-aware period filters map these windows onto the
 * EXISTING Gregorian fiscal periods — never a second engine). */
export interface HijriMonthBounds {
  readonly ah: number;
  readonly month: number;
  readonly monthNameEn: string;
  readonly monthNameAr: string;
  readonly startIso: string;
  readonly endIso: string;
  readonly lengthDays: number;
}

/** The API metadata surface — the shipped range, the provenance
 * disclosure, the official source, and the edge policy, for the
 * in-product informational/settings surfaces (W-232 renders it). */
export interface UmmAlQuraCalendarInfo {
  readonly tableId: string;
  readonly tableVersion: number;
  readonly shippedRange: {
    readonly firstHijri: string;
    readonly lastHijri: string;
    readonly firstGregorian: string;
    readonly lastGregorian: string;
    readonly hijriYears: number;
    readonly months: number;
    readonly gregorianDays: number;
  };
  readonly provenance: {
    readonly methodEn: string;
    readonly methodAr: string;
    readonly status: "REQUIRES_VERIFICATION";
  };
  readonly officialSource: UmmAlQuraOfficialSource;
  readonly edgePolicy: {
    readonly marker: "REQUIRES_VERIFICATION";
    readonly appliesTo: "hijri-month-boundary-days";
    readonly refusalOutsideShippedRange: true;
  };
}

// -- the helpers -------------------------------------------------------------------

/** Parse an ISO `YYYY-MM-DD` string into a civil triple. */
function parseIsoRaw(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (match === null) {
    return null;
  }
  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);
  return { year, month, day };
}

function parseIso(iso: string): { year: number; month: number; day: number } | null {
  const parsed = parseIsoRaw(iso);
  if (parsed === null) {
    return null;
  }
  // The civil round-trip validity check: a date that does not survive
  // civilFromDays(daysFromCivil(…)) unchanged is not a calendar date
  // (2021-02-30, 2021-13-01 …) — no Gregorian leap logic duplicated.
  const roundTrip = civilFromDays(daysFromCivil(parsed.year, parsed.month, parsed.day));
  if (roundTrip.year !== parsed.year || roundTrip.month !== parsed.month || roundTrip.day !== parsed.day) {
    return null;
  }
  return parsed;
}

function monthStartDn(index: number): number {
  return MONTH_START_DNS[index] ?? END_EXCLUSIVE_DN;
}

/** The next month start's day number (the exclusive sentinel closes
 * the final month — every covered month's length is table-derived). */
function monthLengthOf(index: number): number {
  return monthStartDn(index + 1) - monthStartDn(index);
}

/** The rightmost covered month index whose start is ≤ dn (binary
 * search over the ascending day numbers — the caller guarantees dn
 * within [FIRST_DN, END_EXCLUSIVE_DN)). */
function findMonthIndex(dn: number): number {
  let low = 0;
  let high = MONTH_START_DNS.length - 1;
  while (low < high) {
    const mid = floorDiv(low + high + 1, 2);
    if (monthStartDn(mid) <= dn) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low;
}

function monthNames(month: number): { nameEn: string; nameAr: string } {
  const entry = HIJRI_MONTH_NAMES[month - 1];
  if (entry === undefined) {
    throw new Error(`umm-alqura-data.ts: month ${month} has no name row`);
  }
  return entry;
}

function edgeMarkerFor(day: number, monthLength: number): UmmAlQuraEdgeMarker | null {
  return day === 1 || day === monthLength
    ? { requiresVerification: true, reason: "MONTH_BOUNDARY", officialSource: UMM_ALQURA_OFFICIAL_SOURCE }
    : null;
}

function shippedRange(): {
  firstHijri: string;
  lastHijri: string;
  firstGregorian: string;
  lastGregorian: string;
} {
  return {
    firstHijri: `${UMM_ALQURA_TABLE_FIRST_AH}-01-01`,
    lastHijri: `${UMM_ALQURA_TABLE_LAST_AH}-12-${String(monthLengthOf(MONTH_COUNT - 1)).padStart(2, "0")}`,
    firstGregorian: isoFromDays(FIRST_DN),
    lastGregorian: isoFromDays(LAST_DN),
  };
}

// -- the service -------------------------------------------------------------------

/** Gregorian → Hijri (ISO `YYYY-MM-DD` in, the Hijri date + the edge
 * marker out). Outside the shipped range: the typed
 * REQUIRES_VERIFICATION refusal — never an extrapolated guess. */
export function toHijri(gregorianIso: string): HijriConversionResult {
  const parsed = parseIso(gregorianIso);
  if (parsed === null) {
    throw new HijriDateInvalidError({
      reason: `the Gregorian input must be a calendar date in ISO YYYY-MM-DD form (received ${JSON.stringify(gregorianIso)})`,
    });
  }
  const dn = daysFromCivil(parsed.year, parsed.month, parsed.day);
  if (dn < FIRST_DN || dn >= END_EXCLUSIVE_DN) {
    throw new UmmAlQuraOutsideShippedTableError({
      direction: "GREGORIAN_TO_HIJRI",
      requested: gregorianIso,
      shippedRange: shippedRange(),
      officialSourceUrl: UMM_ALQURA_OFFICIAL_SOURCE.url,
    });
  }
  const index = findMonthIndex(dn);
  const startDn = monthStartDn(index);
  const monthLength = monthLengthOf(index);
  const day = dn - startDn + 1;
  const month = (index % 12) + 1;
  const ah = UMM_ALQURA_TABLE_FIRST_AH + floorDiv(index, 12);
  const names = monthNames(month);
  return {
    hijri: { ah, month, day, monthNameEn: names.nameEn, monthNameAr: names.nameAr },
    edgeMarker: edgeMarkerFor(day, monthLength),
  };
}

/** Hijri → Gregorian. Outside the shipped range (or a date the
 * shipped tabular calendar does not carry): the typed refusal —
 * never a guess. */
export function toGregorian(input: { ah: number; month: number; day: number }): GregorianConversionResult {
  const { ah, month, day } = input;
  if (!Number.isInteger(ah) || !Number.isInteger(month) || !Number.isInteger(day)) {
    throw new HijriDateInvalidError({
      reason: "ah, month and day must be integers",
    });
  }
  if (ah < UMM_ALQURA_TABLE_FIRST_AH || ah > UMM_ALQURA_TABLE_LAST_AH) {
    throw new UmmAlQuraOutsideShippedTableError({
      direction: "HIJRI_TO_GREGORIAN",
      requested: `${ah}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")} AH`,
      shippedRange: shippedRange(),
      officialSourceUrl: UMM_ALQURA_OFFICIAL_SOURCE.url,
    });
  }
  if (month < 1 || month > 12) {
    throw new HijriDateInvalidError({
      reason: `month must be 1–12 (received ${month})`,
    });
  }
  const index = (ah - UMM_ALQURA_TABLE_FIRST_AH) * 12 + (month - 1);
  const monthLength = monthLengthOf(index);
  if (day < 1 || day > monthLength) {
    throw new HijriDateInvalidError({
      reason: `day must be 1–${monthLength} for ${ah}-${String(month).padStart(2, "0")} in the shipped tabular calendar (received ${day})`,
    });
  }
  const dn = monthStartDn(index) + day - 1;
  const civil = civilFromDays(dn);
  return {
    gregorian: { iso: isoFromDays(dn), year: civil.year, month: civil.month, day: civil.day },
    edgeMarker: edgeMarkerFor(day, monthLength),
  };
}

/** A covered Hijri month's Gregorian window (start/end ISO + length
 * + the canonical names) — the W-232 period-filter handoff: Hijri
 * ranges map onto the EXISTING Gregorian fiscal periods through
 * these windows, never a second fiscal engine (D-02). */
export function hijriMonthBounds(ah: number, month: number): HijriMonthBounds {
  if (!Number.isInteger(ah) || !Number.isInteger(month)) {
    throw new HijriDateInvalidError({ reason: "ah and month must be integers" });
  }
  if (ah < UMM_ALQURA_TABLE_FIRST_AH || ah > UMM_ALQURA_TABLE_LAST_AH) {
    throw new UmmAlQuraOutsideShippedTableError({
      direction: "HIJRI_TO_GREGORIAN",
      requested: `${ah}-${String(month).padStart(2, "0")} AH`,
      shippedRange: shippedRange(),
      officialSourceUrl: UMM_ALQURA_OFFICIAL_SOURCE.url,
    });
  }
  if (month < 1 || month > 12) {
    throw new HijriDateInvalidError({ reason: `month must be 1–12 (received ${month})` });
  }
  const index = (ah - UMM_ALQURA_TABLE_FIRST_AH) * 12 + (month - 1);
  const names = monthNames(month);
  return {
    ah,
    month,
    monthNameEn: names.nameEn,
    monthNameAr: names.nameAr,
    startIso: isoFromDays(monthStartDn(index)),
    endIso: isoFromDays(monthStartDn(index) + monthLengthOf(index) - 1),
    lengthDays: monthLengthOf(index),
  };
}

/** THE IN-PRODUCT METADATA SURFACE — the shipped range, the fully
 * disclosed provenance (the arithmetic tabular approximation, its
 * REQUIRES_VERIFICATION status), the official source link, and the
 * edge policy: what the informational/settings surfaces render. */
export function ummAlQuraCalendarInfo(): UmmAlQuraCalendarInfo {
  return {
    tableId: `umm-alqura-tabular-v${UMM_ALQURA_TABLE_VERSION}`,
    tableVersion: UMM_ALQURA_TABLE_VERSION,
    shippedRange: {
      ...shippedRange(),
      hijriYears: UMM_ALQURA_TABLE_LAST_AH - UMM_ALQURA_TABLE_FIRST_AH + 1,
      months: MONTH_COUNT,
      gregorianDays: LAST_DN - FIRST_DN + 1,
    },
    provenance: {
      methodEn:
        "The arithmetic (tabular) Islamic calendar construction (Dershowitz & Reingold; the 'Kuwaiti algorithm' family), generated by the documented construction module and shipped in-repo as data — a tabular APPROXIMATION of the official Umm al-Qura calendar that can diverge from official moon-sighting announcements near month boundaries (every month-boundary day carries the REQUIRES_VERIFICATION marker with the official source linked); not a copy of the KACST publication.",
      methodAr:
        "التقويم الإسلامي الحسابي الجدولي (بناء Dershowitz–Reingold؛ أسرة «الخوارزمية الكويتية») مولَّداً بوحدة البناء الموثَّقة ومشحوناً في المستودع بياناتٍ — تقديرٌ جدولي لتقويم أم القرى الرسمي قد يختلف عن إعلانات رؤية الهلال الرسمية قرب حدود الشهور، ولذلك يحمل كل يوم من أيام حدود الشهر علامة «يتطلب التحقق» مع رابط المصدر الرسمي؛ وليس نسخةً من نشر مدينة الملك عبدالعزيز للعلوم والتقنية.",
      status: "REQUIRES_VERIFICATION",
    },
    officialSource: UMM_ALQURA_OFFICIAL_SOURCE,
    edgePolicy: {
      marker: "REQUIRES_VERIFICATION",
      appliesTo: "hijri-month-boundary-days",
      refusalOutsideShippedRange: true,
    },
  };
}
