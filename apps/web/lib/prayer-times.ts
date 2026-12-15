/**
 * PHASE-063 (W-233 — T-03, D-11, dated 2026-12-15): THE CLIENT-SIDE
 * MIRROR of the prayer-times hint service — the installments-schedule
 * precedent's own law (the same mirror hijri-calendar.ts follows): the
 * authoritative implementation lives in the API
 * (apps/api/src/modules/localization/domain/prayer-times.ts +
 * prayer-times-data.ts + the prayer-times pair of
 * localization-errors.ts — W-233's pure computed service), and this
 * helper reproduces it VERBATIM (the disclosed convention, the same
 * NOAA/USNO formula set, the same typed refusals) so the web's hint
 * chips can NEVER disagree with what the API computes. Any change
 * there MUST be mirrored here; the API suite's anchor pins are the
 * provenance guarantee on the API side and the anchor pins below
 * keep this mirror honest (the mirror law).
 *
 * THE D-11 BOUNDARY (the phase doc's own law, rendered as data):
 * HINTS ONLY — nothing is ever blocked or automated by these times;
 * the chips are informational surfaces on the deferred-post +
 * batch-print planes and no operational path ever consumes this
 * module.
 *
 * THE HONESTY MECHANISMS (carried verbatim from the service):
 *
 * 1. THE METHOD IS DISCLOSED, NEVER CLAIMED OFFICIAL — the Umm
 *    al-Qura University convention on the published NOAA/USNO
 *    general solar-position formula set; an APPROXIMATION whose
 *    every computed result carries the REQUIRES_VERIFICATION marker
 *    + the official-source pointer (the official announced times
 *    are authoritative).
 *
 * 2. THE TYPED REFUSALS — a day the geometry cannot deliver (the
 *    polar day/night class) or a malformed input refuses TYPED
 *    (PRAYER_TIMES_NOT_COMPUTABLE / PRAYER_TIMES_INPUT_INVALID, the
 *    422 fall-through family), never a guessed or wrapped time; the
 *    hint surfaces CATCH these refusals and render the honest note.
 */
import { DomainError } from "@erp/domain-core";

// -- the shipped reference data (verbatim from prayer-times-data.ts) ----------------

/** The computation method's version — bumped deliberately when the
 * convention parameters or the formula set change (the D-04
 * versioning law applied to the hint service). */
export const PRAYER_TIMES_METHOD_VERSION = 1;

/** The six canonical prayer keys (the schedule order). */
export type PrayerKey = "FAJR" | "SHUROOQ" | "DHUHR" | "ASR" | "MAGHRIB" | "ISHA";

/** A canonical prayer name (AR/EN — domain data, never i18n keys —
 * the W-232 Hijri-month-names precedent). */
export interface PrayerName {
  readonly key: PrayerKey;
  readonly nameEn: string;
  readonly nameAr: string;
}

export const PRAYER_NAMES: readonly PrayerName[] = [
  { key: "FAJR", nameEn: "Fajr", nameAr: "الفجر" },
  { key: "SHUROOQ", nameEn: "Shurooq", nameAr: "الشروق" },
  { key: "DHUHR", nameEn: "Dhuhr", nameAr: "الظهر" },
  { key: "ASR", nameEn: "Asr", nameAr: "العصر" },
  { key: "MAGHRIB", nameEn: "Maghrib", nameAr: "المغرب" },
  { key: "ISHA", nameEn: "Isha", nameAr: "العشاء" },
];

/** A shipped reference city — the capitals table the hint surfaces
 * resolve the tenant's country against. `utcOffsetMinutes` is the
 * STANDARD (winter) offset — the disclosed baseline; `timeZone` is
 * the IANA identifier a caller uses for a DST-aware offset derivation
 * (the service itself stays pure: it takes the offset as an input). */
export interface PrayerReferenceCity {
  readonly countryCode: string;
  readonly cityEn: string;
  readonly cityAr: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly utcOffsetMinutes: number;
  readonly timeZone: string;
}

/** The DEFAULT reference city — Mecca, the Umm al-Qura convention's
 * own home (the honest fallback for a tenant whose country the table
 * does not carry: the hint names its city, never a guess). */
export const PRAYER_DEFAULT_CITY: PrayerReferenceCity = {
  countryCode: "SA-MEK",
  cityEn: "Mecca",
  cityAr: "مكة المكرمة",
  latitude: 21.4225,
  longitude: 39.8262,
  utcOffsetMinutes: 180,
  timeZone: "Asia/Riyadh",
};

/** The capitals table (the GCC states + the regional packs' anchors:
 * Yemen, Jordan, Egypt — the phase's own country-pack set). */
export const PRAYER_REFERENCE_CITIES: readonly PrayerReferenceCity[] = [
  { countryCode: "SA", cityEn: "Riyadh", cityAr: "الرياض", latitude: 24.7136, longitude: 46.6753, utcOffsetMinutes: 180, timeZone: "Asia/Riyadh" },
  { countryCode: "AE", cityEn: "Abu Dhabi", cityAr: "أبوظبي", latitude: 24.4539, longitude: 54.3773, utcOffsetMinutes: 240, timeZone: "Asia/Dubai" },
  { countryCode: "BH", cityEn: "Manama", cityAr: "المنامة", latitude: 26.2285, longitude: 50.586, utcOffsetMinutes: 180, timeZone: "Asia/Bahrain" },
  { countryCode: "KW", cityEn: "Kuwait City", cityAr: "مدينة الكويت", latitude: 29.3759, longitude: 47.9774, utcOffsetMinutes: 180, timeZone: "Asia/Kuwait" },
  { countryCode: "QA", cityEn: "Doha", cityAr: "الدوحة", latitude: 25.2854, longitude: 51.531, utcOffsetMinutes: 180, timeZone: "Asia/Qatar" },
  { countryCode: "OM", cityEn: "Muscat", cityAr: "مسقط", latitude: 23.588, longitude: 58.3829, utcOffsetMinutes: 240, timeZone: "Asia/Muscat" },
  { countryCode: "YE", cityEn: "Sana'a", cityAr: "صنعاء", latitude: 15.3694, longitude: 44.191, utcOffsetMinutes: 180, timeZone: "Asia/Aden" },
  { countryCode: "JO", cityEn: "Amman", cityAr: "عمّان", latitude: 31.9539, longitude: 35.9106, utcOffsetMinutes: 180, timeZone: "Asia/Amman" },
  { countryCode: "EG", cityEn: "Cairo", cityAr: "القاهرة", latitude: 30.0444, longitude: 31.2357, utcOffsetMinutes: 120, timeZone: "Africa/Cairo" },
];

/** The tenant country → the reference city (the capitals table's own
 * key); an unknown/absent country falls to the DEFAULT (Mecca) — the
 * hint always names its city, never a guessed location. */
export function prayerReferenceCityForCountry(countryCode: string | null): PrayerReferenceCity {
  if (countryCode === null) {
    return PRAYER_DEFAULT_CITY;
  }
  const normalized = countryCode.trim().toUpperCase();
  return (
    PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === normalized) ?? PRAYER_DEFAULT_CITY
  );
}

/** The official prayer-times source — the IN-PRODUCT pointer (the
 * official-sources register discipline: a baseline portal domain
 * flagged for confirmation at verification time; only the official
 * publication flips a fact to verified). The Umm al-Qura calendar
 * portal publishes the KSA official prayer-time schedule (the mosque
 * standard the disclosed convention computes). */
export interface PrayerTimesOfficialSource {
  readonly authorityAr: string;
  readonly authorityEn: string;
  readonly url: string;
  readonly urlStatus: "BASELINE_DOMAIN_REQUIRES_VERIFICATION";
  readonly status: "REQUIRES_VERIFICATION";
  readonly noteEn: string;
  readonly noteAr: string;
}

export const PRAYER_TIMES_OFFICIAL_SOURCE: PrayerTimesOfficialSource = {
  authorityAr: "تقويم أم القرى — المواقيت الرسمية، المملكة العربية السعودية",
  authorityEn: "The Umm al-Qura calendar — official prayer times, Kingdom of Saudi Arabia",
  url: "https://www.ummulqura.org.sa/",
  urlStatus: "BASELINE_DOMAIN_REQUIRES_VERIFICATION",
  status: "REQUIRES_VERIFICATION",
  noteEn:
    "The official Umm al-Qura portal (the KSA official calendar and prayer-time schedule). The portal domain is a research baseline flagged for confirmation at verification time — the official-sources register discipline; only the official publication flips a fact to verified.",
  noteAr:
    "بوابة تقويم أم القرى الرسمية (التقويم ومواقيت الصلاة الرسمية للمملكة العربية السعودية). نطاق البوابة خط أساس بحثي يُثبَّت وقت التحقق وفق منهجية سجل المصادر الرسمية، ولا يُعتمد أي تثبيت إلا من النشر الرسمي.",
};

// -- the typed refusals (the prayer-times pair of localization-errors.ts) ------------

/** The prayer-times input's shape is not computable — the validation
 * floor; never a computed guess. */
export class PrayerTimesInputInvalidError extends DomainError {
  constructor(details: { reason: string }) {
    super("PRAYER_TIMES_INPUT_INVALID", `Prayer-times computation refused: ${details.reason}`, details);
  }
}

/** The day's geometry cannot deliver one of the six times at the
 * location (the polar day/night class) — the typed fail-closed
 * refusal carrying the official-source pointer, never a guessed or
 * wrap-around time. */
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

// -- the shipped computation range (verbatim from prayer-times.ts) -------------------

/** The Gregorian years the disclosed formula set is shipped for —
 * outside it the input is refused typed (never an extrapolation:
 * the NOAA day-angle parameterization is disclosed for the
 * contemporary era, not a perpetual ephemeris). */
export const PRAYER_TIMES_FIRST_YEAR = 1900;
export const PRAYER_TIMES_LAST_YEAR = 2200;

/** The Isha interval rule's documented latitude band (the Umm
 * al-Qura convention's own published rule): INSIDE the band Isha =
 * Maghrib + 90 minutes; OUTSIDE it the 18.5° depression applies. */
export const PRAYER_ISHA_INTERVAL_BAND = { minAbsLatitude: 16.48, maxAbsLatitude: 48.5 } as const;

/** The convention's angles (degrees) — the disclosed parameters. */
export const PRAYER_CONVENTION_ANGLES = {
  /** The Fajr + the out-of-band Isha depression. */
  fajrDepression: 18.5,
  /** The sunrise/sunset altitude (refraction + semidiameter). */
  riseSetAltitude: -0.833,
  /** The Isha fixed interval (minutes after Maghrib, in-band). */
  ishaIntervalMinutes: 90,
  /** The Asr shadow factor (the Shafi'i standard). */
  asrShadowFactor: 1,
} as const;

// -- the public types ----------------------------------------------------------------

/** The day's six times — minutes of local clock (rounded to the
 * nearest minute; the clock string is derived, never stored twice). */
export interface PrayerTimesResult {
  readonly date: { readonly year: number; readonly month: number; readonly day: number };
  readonly times: Readonly<Record<PrayerKey, number>>;
  /** The REQUIRES_VERIFICATION marker — travels with every computed
   * result (D-11's honesty for the method). */
  readonly method: {
    readonly requiresVerification: true;
    readonly officialSource: PrayerTimesOfficialSource;
  };
}

/** The next prayer at a given local minute-of-day — the pure
 * selection the hint surfaces render; null when the day's window is
 * complete (past Isha — the caller may compute the next day's Fajr
 * and label it, never a wrap-around guess here). */
export interface NextPrayer {
  readonly prayer: PrayerKey;
  readonly atMinutes: number;
}

/** The method metadata surface — what the informational surfaces
 * render: the disclosed convention + formula set, the accuracy
 * class, the official source, and the D-11 usage policy. */
export interface PrayerTimesMethodInfo {
  readonly methodId: string;
  readonly methodVersion: number;
  readonly method: {
    readonly nameEn: string;
    readonly nameAr: string;
    readonly parametersEn: string;
    readonly parametersAr: string;
    readonly status: "REQUIRES_VERIFICATION";
  };
  readonly accuracyClass: { readonly en: string; readonly ar: string };
  readonly officialSource: PrayerTimesOfficialSource;
  readonly usagePolicy: {
    readonly hintsOnly: true;
    readonly blocksNothing: true;
    readonly noteEn: string;
    readonly noteAr: string;
  };
}

// -- the civil-day helpers (self-contained — the mirror's one-file law) ----------------

/** The house integer-division law (the ADR-0009 Math.* ban's own
 * answer — the W-224/umm-alqura-construction precedent's own form,
 * the negative arm included; total over the integer inputs it serves
 * here: the civil-date arithmetic and the clock formatter). */
function floorDiv(value: number, tile: number): number {
  const quotient = (value - (value % tile)) / tile;
  return quotient * tile > value ? quotient - 1 : quotient;
}

/** Round-half-up over the finite reals (the ADR-0009 Math.round ban
 * honored): identical to Math.round(x) everywhere — Math.round is
 * floor(x + 0.5) — with the floor taken by the house floorDiv law,
 * never a banned floating-point intrinsic. */
function roundHalfUp(value: number): number {
  return floorDiv(value + 0.5, 1);
}

/** Days since 1970-01-01 of a civil date (the Howard Hinnant
 * algorithm — the same integer arithmetic the umm-alqura
 * construction uses; embedded here so the module stays
 * self-contained and the web mirror reproduces ONE file). */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = floorDiv(y, 400);
  const yoe = y - era * 400; // [0, 399]
  const mp = month > 2 ? month - 3 : month + 9; // [0, 11]
  const doy = floorDiv(153 * mp + 2, 5) + day - 1; // [0, 365]
  const doe = yoe * 365 + floorDiv(yoe, 4) - floorDiv(yoe, 100) + doy; // [0, 146096]
  return era * 146097 + doe - 719468;
}

/** The day-of-year (1-based) — the NOAA formula set's own parameter
 * (the 365-day parameterization; the leap-year residual is inside
 * the disclosed accuracy class). */
function dayOfYear(year: number, month: number, day: number): number {
  return daysFromCivil(year, month, day) - daysFromCivil(year, 1, 1) + 1;
}

// -- the solar geometry (the disclosed NOAA/USNO formula set) ------------------------

/** The solar declination (radians) for the day-of-year — the NOAA
 * general solar position Fourier series. */
function declinationRad(n: number): number {
  const b = (2 * Math.PI * (n - 1)) / 365;
  return (
    0.006918 -
    0.399912 * Math.cos(b) +
    0.070257 * Math.sin(b) -
    0.006758 * Math.cos(2 * b) +
    0.000907 * Math.sin(2 * b) -
    0.002697 * Math.cos(3 * b) +
    0.00148 * Math.sin(3 * b)
  );
}

/** The equation of time (minutes) for the day-of-year — the same
 * NOAA series. */
function equationOfTimeMinutes(n: number): number {
  const b = (2 * Math.PI * (n - 1)) / 365;
  return (
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(b) -
      0.032077 * Math.sin(b) -
      0.014615 * Math.cos(2 * b) -
      0.040849 * Math.sin(2 * b))
  );
}

// -- the input floor -------------------------------------------------------------------

interface CivilInput {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly latitude: number;
  readonly longitude: number;
  readonly utcOffsetMinutes: number;
}

function parseInput(input: CivilInput): CivilInput {
  const { year, month, day, latitude, longitude, utcOffsetMinutes } = input;
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    !Number.isInteger(utcOffsetMinutes)
  ) {
    throw new PrayerTimesInputInvalidError({
      reason: "year, month, day and utcOffsetMinutes must be integers",
    });
  }
  if (year < PRAYER_TIMES_FIRST_YEAR || year > PRAYER_TIMES_LAST_YEAR) {
    throw new PrayerTimesInputInvalidError({
      reason: `year must be ${PRAYER_TIMES_FIRST_YEAR}–${PRAYER_TIMES_LAST_YEAR} (the shipped computation range; received ${year})`,
    });
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new PrayerTimesInputInvalidError({
      reason: `month/day out of range (received ${year}-${month}-${day})`,
    });
  }
  // The civil round-trip validity check (2026-02-30 and friends refuse).
  if (day > monthLengthOf(year, month)) {
    throw new PrayerTimesInputInvalidError({
      reason: `day must be 1–${monthLengthOf(year, month)} for ${year}-${String(month).padStart(2, "0")} (received ${day})`,
    });
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new PrayerTimesInputInvalidError({
      reason: `latitude must be within [-90, 90] degrees (received ${latitude})`,
    });
  }
  if (!Number.isFinite(longitude) || longitude <= -180 || longitude > 180) {
    throw new PrayerTimesInputInvalidError({
      reason: `longitude must be within (-180, 180] degrees (received ${longitude})`,
    });
  }
  if (utcOffsetMinutes < -720 || utcOffsetMinutes > 840) {
    throw new PrayerTimesInputInvalidError({
      reason: `utcOffsetMinutes must be within [-720, 840] (UTC−12…UTC+14; received ${utcOffsetMinutes})`,
    });
  }
  return input;
}

function monthLengthOf(year: number, month: number): number {
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return daysFromCivil(nextYear, nextMonth, 1) - daysFromCivil(year, month, 1);
}

// -- the computation -------------------------------------------------------------------

/** The hour angle (degrees) at a given altitude, or null when the
 * sun never reaches it that day at that location (the polar
 * day/night class — the caller's typed refusal). */
function hourAngleDegrees(altitudeDeg: number, latitudeDeg: number, declRad: number): number | null {
  const lat = (latitudeDeg * Math.PI) / 180;
  const h = (altitudeDeg * Math.PI) / 180;
  const cosH =
    (Math.sin(h) - Math.sin(lat) * Math.sin(declRad)) / (Math.cos(lat) * Math.cos(declRad));
  if (cosH < -1 || cosH > 1) {
    return null;
  }
  return (Math.acos(cosH) * 180) / Math.PI;
}

/** The rounded minute-of-day for an event — refuses (null → the
 * caller's typed refusal) when the raw time leaves the day window
 * (never a wrap-around guess). */
function minuteOfDay(rawMinutes: number): number | null {
  if (!Number.isFinite(rawMinutes) || rawMinutes < 0 || rawMinutes >= 1440) {
    return null;
  }
  return roundHalfUp(rawMinutes);
}

/**
 * The day's six prayer times for a civil date + location + UTC
 * offset (minutes). Typed refusals (never a guessed or wrapped time):
 * PRAYER_TIMES_INPUT_INVALID for a malformed input;
 * PRAYER_TIMES_NOT_COMPUTABLE when the day's geometry cannot deliver
 * one of the six (the polar day/night class) — the refusal carries
 * the official-source pointer.
 */
export function prayerTimesForDate(input: {
  year: number;
  month: number;
  day: number;
  latitude: number;
  longitude: number;
  utcOffsetMinutes: number;
}): PrayerTimesResult {
  const { year, month, day, latitude, longitude, utcOffsetMinutes } = parseInput(input);
  const n = dayOfYear(year, month, day);
  const decl = declinationRad(n);
  const eot = equationOfTimeMinutes(n);

  // The solar transit, in local clock minutes: the UTC moment the
  // apparent solar time is 12:00 at the longitude, shifted by the
  // caller's offset.
  const solarNoonMinutes =
    (12 - longitude / 15 - eot / 60) * 60 + utcOffsetMinutes;

  const eventAt = (altitudeDeg: number, rising: boolean): number | null => {
    const h = hourAngleDegrees(altitudeDeg, latitude, decl);
    if (h === null) {
      return null;
    }
    return solarNoonMinutes + (rising ? -1 : 1) * h * 4;
  };

  // The Asr altitude: cot(alt) = shadowFactor + tan(|lat − decl|).
  const asrAltitudeDeg =
    (Math.atan(
      1 /
        (PRAYER_CONVENTION_ANGLES.asrShadowFactor +
          Math.tan(Math.abs((latitude * Math.PI) / 180 - decl))),
    ) *
      180) /
    Math.PI;

  const fajr = eventAt(-PRAYER_CONVENTION_ANGLES.fajrDepression, true);
  const shurooq = eventAt(PRAYER_CONVENTION_ANGLES.riseSetAltitude, true);
  const asr = eventAt(asrAltitudeDeg, false);
  const maghrib = eventAt(PRAYER_CONVENTION_ANGLES.riseSetAltitude, false);

  const inIntervalBand =
    Math.abs(latitude) >= PRAYER_ISHA_INTERVAL_BAND.minAbsLatitude &&
    Math.abs(latitude) <= PRAYER_ISHA_INTERVAL_BAND.maxAbsLatitude;
  const isha = inIntervalBand
    ? maghrib !== null
      ? maghrib + PRAYER_CONVENTION_ANGLES.ishaIntervalMinutes
      : null
    : eventAt(-PRAYER_CONVENTION_ANGLES.fajrDepression, false);

  const computed: ReadonlyArray<[PrayerKey, number | null]> = [
    ["FAJR", fajr],
    ["SHUROOQ", shurooq],
    ["DHUHR", solarNoonMinutes],
    ["ASR", asr],
    ["MAGHRIB", maghrib],
    ["ISHA", isha],
  ];

  const times: Record<PrayerKey, number> = {
    FAJR: 0,
    SHUROOQ: 0,
    DHUHR: 0,
    ASR: 0,
    MAGHRIB: 0,
    ISHA: 0,
  };
  for (const [key, raw] of computed) {
    const minute = raw === null ? null : minuteOfDay(raw);
    if (minute === null) {
      throw new PrayerTimesNotComputableError({
        year,
        month,
        day,
        latitude,
        longitude,
        prayer: key,
        reason: "SUN_NEVER_REACHES_REQUIRED_ALTITUDE_OR_LEAVES_THE_DAY_WINDOW",
        officialSourceUrl: PRAYER_TIMES_OFFICIAL_SOURCE.url,
      });
    }
    times[key] = minute;
  }

  // The structural honesty floor: the schedule order must hold on the
  // rounded minutes (a broken order is a geometry artifact, never a
  // schedule — the typed refusal).
  let previous: number | null = null;
  for (const { key } of PRAYER_NAMES) {
    const value = times[key];
    if (previous !== null && value <= previous) {
      throw new PrayerTimesNotComputableError({
        year,
        month,
        day,
        latitude,
        longitude,
        prayer: key,
        reason: "SCHEDULE_ORDER_BROKEN_AT_THIS_LOCATION_OR_DATE",
        officialSourceUrl: PRAYER_TIMES_OFFICIAL_SOURCE.url,
      });
    }
    previous = value;
  }

  return {
    date: { year, month, day },
    times,
    method: {
      requiresVerification: true,
      officialSource: PRAYER_TIMES_OFFICIAL_SOURCE,
    },
  };
}

/** The convenience wrapper over the shipped reference cities: the
 * city's own coordinates + STANDARD offset (the disclosed baseline —
 * a DST-aware caller derives the offset itself and calls
 * prayerTimesForDate directly). */
export function prayerTimesForCity(input: {
  year: number;
  month: number;
  day: number;
  city: PrayerReferenceCity;
}): PrayerTimesResult {
  return prayerTimesForDate({
    year: input.year,
    month: input.month,
    day: input.day,
    latitude: input.city.latitude,
    longitude: input.city.longitude,
    utcOffsetMinutes: input.city.utcOffsetMinutes,
  });
}

/** The next prayer at a local minute-of-day — the pure selection the
 * hint surfaces render (null past Isha: the caller may compute the
 * next day's Fajr and label it; never a wrap-around guess here). */
export function nextPrayerFrom(
  result: PrayerTimesResult,
  nowMinutesOfDay: number,
): NextPrayer | null {
  if (!Number.isFinite(nowMinutesOfDay) || nowMinutesOfDay < 0 || nowMinutesOfDay >= 1440) {
    throw new PrayerTimesInputInvalidError({
      reason: `nowMinutesOfDay must be within [0, 1440) (received ${nowMinutesOfDay})`,
    });
  }
  for (const { key } of PRAYER_NAMES) {
    if (result.times[key] > nowMinutesOfDay) {
      return { prayer: key, atMinutes: result.times[key] };
    }
  }
  return null;
}

/** The canonical HH:MM clock string of a minute-of-day (the
 * presentation-side formatter both batteries pin — LTR/bidi-safe at
 * the render site). */
export function prayerClock(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0 || minutes >= 1440) {
    throw new PrayerTimesInputInvalidError({
      reason: `minutes must be within [0, 1440) (received ${minutes})`,
    });
  }
  const m = roundHalfUp(minutes);
  return `${String(floorDiv(m, 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** THE METHOD METADATA SURFACE — the disclosed convention + formula
 * set + accuracy class + the official source + the D-11 usage
 * policy: what every informational surface renders alongside a hint. */
export function prayerTimesMethodInfo(): PrayerTimesMethodInfo {
  return {
    methodId: `umm-alqura-convention-v${PRAYER_TIMES_METHOD_VERSION}`,
    methodVersion: PRAYER_TIMES_METHOD_VERSION,
    method: {
      nameEn:
        "The Umm al-Qura University convention (the KSA official mosque-schedule standard), computed on the published NOAA/USNO general solar-position formula set",
      nameAr:
        "قاعدة جامعة أم القرى (معيار مواقيت المساجد الرسمي في المملكة العربية السعودية)، محسوبة على صيغ الموقع الشمسي العامة المنشورة (NOAA/USNO)",
      parametersEn:
        "Fajr: sun at 18.5° depression · Shurooq/Maghrib: −0.833° (refraction + semidiameter) · Dhuhr: the solar transit (no invented zawal guard — the official schedule's own zawal is part of the official announcement) · Asr: the Shafi'i standard shadow factor 1 · Isha: Maghrib + 90 minutes within the convention's documented latitude band 16.48°–48.5° (both signs), the 18.5° depression outside it. The solar geometry: the day-angle Fourier series for the declination and the equation of time (the 365-day parameterization — the leap-year residual is inside the disclosed accuracy class).",
      parametersAr:
        "الفجر: الشمس على انخفاض 18.5 درجة · الشروق/المغرب: −0.833 درجة (الانكسار ونصف قطر القرص) · الظهر: عبور الشمس (لا يُخترع زوال — زوال الجدول الرسمي جزء من الإعلان الرسمي) · العصر: ظل الشافعي بمعامل 1 · العشاء: المغرب + 90 دقيقة داخل نطاق العروض الموثق 16.48–48.5 درجة (بالإشارتين)، وانخفاض 18.5 درجة خارج النطاق. الهندسة الشمسية: متسلسلات فورييه لزاوية اليوم للميل ومعادلة الوقت (تقسيم 365 يوماً — فرق السنة الكبيسة داخل فئة الدقة المصرّح عنها).",
      status: "REQUIRES_VERIFICATION",
    },
    accuracyClass: {
      en: "A computed APPROXIMATION: typically within a few minutes of the officially announced times; the official announced times are authoritative. This service ships hints for scheduling awareness only — it is not the official schedule.",
      ar: "تقدير حسابي: يختلف عادةً عن المواقيت الرسمية المعلنة بدقائق معدودة؛ والمواقيت الرسمية المعلنة هي المرجع. هذه الخدمة تقدّم تنبيهاً للجدولة فقط — وليست الجدول الرسمي.",
    },
    officialSource: PRAYER_TIMES_OFFICIAL_SOURCE,
    usagePolicy: {
      hintsOnly: true,
      blocksNothing: true,
      noteEn:
        "Hints only, never blocking (the phase's own law): nothing operational ever depends on these times; no job is blocked, scheduled, or automated by them; every surface renders them as informational chips with the official source linked.",
      noteAr:
        "تنبيهات فقط ولا تعطيل بأي حال (قانون المرحلة نفسه): لا تعتمد أي عملية تشغيلية على هذه المواقيت؛ ولا توقف أي مهمة ولا تُجدول ولا تؤتمت بسببها؛ وتعرضها كل الواجهات كشارات استرشادية مع رابط المصدر الرسمي.",
    },
  };
}
