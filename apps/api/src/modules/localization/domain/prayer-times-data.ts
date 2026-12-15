/**
 * PHASE-063 (W-233 — T-03, D-11, dated 2026-12-15): THE PRAYER-TIMES
 * DATA — the disclosed reference-city table + the canonical prayer
 * names + the official-source pointer, the pure service's shipped
 * substrate (NO table: the flag + a pure computed service is D-11's
 * own law — the DB chain stays 231).
 *
 * THE THREE HONESTY MECHANISMS (the W-231 verification discipline,
 * applied to a COMPUTED approximation instead of a tabular one):
 *
 * 1. THE METHOD IS DISCLOSED, NEVER CLAIMED OFFICIAL — the service
 *    computes per the Umm al-Qura University convention (the KSA
 *    mosque-schedule standard) using the published NOAA/USNO general
 *    solar-position formula set; it is an APPROXIMATION of the
 *    officially announced times, and every computed result carries
 *    the REQUIRES_VERIFICATION marker + the official-source pointer
 *    (D-11's "REQUIRES_VERIFICATION honesty for the method").
 *
 * 2. THE REFERENCE CITIES ARE SHIPPED DATA — the capitals table
 *    (coordinates + standard UTC offsets + IANA zones) is the
 *    disclosed provenance: a hint always names ITS city; an unknown
 *    tenant country falls to the DEFAULT reference city (Mecca — the
 *    method's own home), never a guessed location.
 *
 * 3. HINTS ONLY, NEVER BLOCKING (D-11's own law) — the method
 *    metadata carries the usage policy verbatim: nothing operational
 *    ever depends on these times; no surface may block or automate
 *    on them; the official announced times are authoritative.
 */

/** The computation method's version — bumped deliberately when the
 * convention parameters or the formula set change (the D-04 versioning
 * law applied to the hint service; corrections are deliberate). */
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
 * STANDARD (winter) offset — the disclosed baseline; `timeZone` is the
 * IANA identifier a caller uses for a DST-aware offset derivation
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
