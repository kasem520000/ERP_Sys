import { describe, expect, it } from "vitest";

/**
 * PHASE-063 (W-233 — T-03, D-11): THE CLIENT-SIDE MIRROR'S OWN SUITE —
 * the copy-honesty pins. The authoritative implementation lives in
 * the API (W-233's prayer-times service + its 18-test suite: the
 * anchors, the invariants, the typed refusals, the discipline);
 * apps/web CANNOT import it (the DEPENDENCY_RULES §3 boundary — the
 * violation fixture proves the lint enforces it), so this mirror
 * reproduces it verbatim and these tests pin the mirror against the
 * PUBLISHED CONSTANTS the API suite itself asserts (the same anchor
 * values, the same typed-refusal shapes, the same metadata
 * disclosure): if either side drifts, these pins break loudly (the
 * mirror law — the hijri-calendar mirror's own discipline).
 */
import {
  PRAYER_CONVENTION_ANGLES,
  PRAYER_DEFAULT_CITY,
  PRAYER_ISHA_INTERVAL_BAND,
  PRAYER_NAMES,
  PRAYER_REFERENCE_CITIES,
  PRAYER_TIMES_OFFICIAL_SOURCE,
  PrayerTimesInputInvalidError,
  PrayerTimesNotComputableError,
  nextPrayerFrom,
  prayerClock,
  prayerReferenceCityForCountry,
  prayerTimesForCity,
  prayerTimesForDate,
  prayerTimesMethodInfo,
} from "../../lib/prayer-times";

const MECCA = PRAYER_DEFAULT_CITY;

describe("PHASE-063 W-233 the prayer-times client mirror — the published anchor pins", () => {
  it("Mecca 2026-12-15 matches the API suite's anchor (all six times, the disclosed algorithm's own output)", () => {
    const result = prayerTimesForCity({ year: 2026, month: 12, day: 15, city: MECCA });
    expect(result.times).toEqual({
      FAJR: 329,
      SHUROOQ: 411,
      DHUHR: 736,
      ASR: 920,
      MAGHRIB: 1061,
      ISHA: 1151,
    });
    expect(prayerClock(result.times.FAJR)).toBe("05:29");
    expect(prayerClock(result.times.ASR)).toBe("15:20");
    expect(prayerClock(result.times.ISHA)).toBe("19:11");
  });

  it("the seasonal + regional anchors the API suite pins — Riyadh solstice · Sana'a (outside the interval band) · Cairo winter", () => {
    const riyadh = prayerTimesForCity({
      year: 2026,
      month: 6,
      day: 21,
      city: PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === "SA")!,
    });
    expect(riyadh.times).toEqual({
      FAJR: 213,
      SHUROOQ: 304,
      DHUHR: 715,
      ASR: 916,
      MAGHRIB: 1125,
      ISHA: 1215,
    });

    const sanaa = prayerTimesForCity({
      year: 2026,
      month: 6,
      day: 21,
      city: PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === "YE")!,
    });
    expect(sanaa.times.ISHA - sanaa.times.MAGHRIB).not.toBe(PRAYER_CONVENTION_ANGLES.ishaIntervalMinutes);

    const cairo = prayerTimesForCity({
      year: 2026,
      month: 12,
      day: 15,
      city: PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === "EG")!,
    });
    expect(prayerClock(cairo.times.DHUHR)).toBe("11:50");
  });

  it("the equinox symmetry invariant (Mecca 2026-03-20: shurooq + maghrib = 2 × dhuhr on the rounded minutes)", () => {
    const equinox = prayerTimesForCity({ year: 2026, month: 3, day: 20, city: MECCA });
    expect(equinox.times.SHUROOQ + equinox.times.MAGHRIB).toBe(2 * equinox.times.DHUHR);
  });

  it("the Isha interval rule inside the convention band (exactly Maghrib + 90 minutes)", () => {
    const day = prayerTimesForCity({ year: 2026, month: 12, day: 15, city: MECCA });
    expect(day.times.ISHA - day.times.MAGHRIB).toBe(PRAYER_CONVENTION_ANGLES.ishaIntervalMinutes);
    expect(PRAYER_ISHA_INTERVAL_BAND.maxAbsLatitude).toBe(48.5);
  });

  it("the next-prayer selection: the strict successor + the honest null past Isha (never a wrap-around guess)", () => {
    const day = prayerTimesForCity({ year: 2026, month: 12, day: 15, city: MECCA });
    expect(nextPrayerFrom(day, 300)).toEqual({ prayer: "FAJR", atMinutes: 329 });
    expect(nextPrayerFrom(day, 329)).toEqual({ prayer: "SHUROOQ", atMinutes: 411 });
    expect(nextPrayerFrom(day, 1151)).toBeNull();
    expect(() => nextPrayerFrom(day, 1440)).toThrow(PrayerTimesInputInvalidError);
  });

  it("the typed refusals — the polar day class + the input floor (the mirror carries the same shapes)", () => {
    expect(() =>
      prayerTimesForDate({
        year: 2026,
        month: 6,
        day: 21,
        latitude: 69.6492,
        longitude: 18.9553,
        utcOffsetMinutes: 120,
      }),
    ).toThrow(PrayerTimesNotComputableError);
    expect(() =>
      prayerTimesForDate({
        year: 2026,
        month: 2,
        day: 30,
        latitude: MECCA.latitude,
        longitude: MECCA.longitude,
        utcOffsetMinutes: 180,
      }),
    ).toThrow(PrayerTimesInputInvalidError);
  });

  it("the discipline payload — the marker + the official source travel with every result; the D-11 usage policy is carried verbatim", () => {
    const result = prayerTimesForCity({ year: 2026, month: 12, day: 15, city: MECCA });
    expect(result.method.requiresVerification).toBe(true);
    expect(result.method.officialSource.url).toBe(PRAYER_TIMES_OFFICIAL_SOURCE.url);

    const info = prayerTimesMethodInfo();
    expect(info.method.status).toBe("REQUIRES_VERIFICATION");
    expect(info.usagePolicy.hintsOnly).toBe(true);
    expect(info.usagePolicy.blocksNothing).toBe(true);
    expect(PRAYER_NAMES).toHaveLength(6);
    expect(PRAYER_NAMES[0]).toEqual({ key: "FAJR", nameEn: "Fajr", nameAr: "الفجر" });
  });

  it("the capitals table + the country resolution (unknown/null falls to the DEFAULT Mecca, never a guess)", () => {
    expect(PRAYER_REFERENCE_CITIES).toHaveLength(9);
    expect(prayerReferenceCityForCountry("SA").cityAr).toBe("الرياض");
    expect(prayerReferenceCityForCountry("ye").cityEn).toBe("Sana'a");
    expect(prayerReferenceCityForCountry("FR")).toEqual(MECCA);
    expect(prayerReferenceCityForCountry(null)).toEqual(MECCA);
  });
});
