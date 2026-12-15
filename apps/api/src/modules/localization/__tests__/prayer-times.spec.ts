import { describe, expect, it } from "vitest";

import { PrayerTimesInputInvalidError, PrayerTimesNotComputableError } from "../domain/localization-errors";
import {
  PRAYER_CONVENTION_ANGLES,
  PRAYER_ISHA_INTERVAL_BAND,
  PRAYER_NAMES,
  PRAYER_REFERENCE_CITIES,
  PRAYER_TIMES_FIRST_YEAR,
  PRAYER_TIMES_LAST_YEAR,
  PRAYER_TIMES_METHOD_VERSION,
  PRAYER_TIMES_OFFICIAL_SOURCE,
  nextPrayerFrom,
  prayerClock,
  prayerReferenceCityForCountry,
  prayerTimesForCity,
  prayerTimesForDate,
  prayerTimesMethodInfo,
  PRAYER_DEFAULT_CITY,
} from "../domain/prayer-times";

/**
 * PHASE-063 (W-233 — T-03, D-11): THE PRAYER-TIMES HINT SERVICE'S OWN
 * SUITE. The wave's mandate: the pure computed hint service (the
 * verification discipline) — the computation method + the official
 * source linked, REQUIRES_VERIFICATION honesty for the method, hints
 * only, never blocking (the phase doc's own law).
 *
 * THE FIXTURE PROVENANCE (the honest disclosure, pinned here): the
 * anchor values below are the DISCLOSED ALGORITHM'S OWN OUTPUT — the
 * Umm al-Qura convention on the NOAA/USNO general solar-position
 * formula set — derived by an INDEPENDENT Python implementation of
 * the same published formulas at authoring time (committed as the
 * evidence-envelope artifact audit-evidence/phase063-plan/
 * w233-prayer-anchors.py), NOT official announced prayer times. That is exactly
 * the accuracy class the method metadata discloses: an approximation
 * for scheduling awareness only; the official announced times are
 * authoritative (every computed result carries the
 * REQUIRES_VERIFICATION marker + the official-source pointer).
 *
 * THE FOUR ARMS:
 *   (1) THE ANCHORS — the disclosed algorithm's independently
 *       computed output at the reference cities (Mecca, Riyadh,
 *       Sana'a, Cairo, Amman…) + the leap-day case.
 *   (2) THE INVARIANTS — the schedule order · the equinox symmetry
 *       (sunrise + sunset = 2 × the transit on the rounded minutes) ·
 *       the Isha interval rule inside the convention band (exactly
 *       Maghrib + 90 minutes) and the angular rule outside it · the
 *       determinism (a pure service computes the same day twice,
 *       identically).
 *   (3) THE EDGES — the typed refusals: the polar day/night class
 *       (the sun never reaches the required depression — never a
 *       guessed or wrapped time) · the input floor (non-integer
 *       parts, a non-calendar date, a year outside the shipped
 *       computation range, a latitude/longitude/offset outside its
 *       floor).
 *   (4) THE DISCIPLINE — every result carries the method marker + the
 *       official source; the metadata surface discloses the
 *       convention, the accuracy class, and the D-11 usage policy
 *       (hints only, blocks nothing); the capitals table resolves the
 *       tenant country (unknown → the DEFAULT Mecca, never a guess).
 */

const OFFICIAL_URL = PRAYER_TIMES_OFFICIAL_SOURCE.url;

/** Mecca's shipped reference row (the method's own home city). */
const MECCA = PRAYER_DEFAULT_CITY;

describe("PHASE-063 W-233 — the prayer-times hint service (T-03, D-11)", () => {
  // -- (1) THE ANCHORS — the disclosed algorithm's own output -----------------------

  it("Mecca 2026-12-15 computes the algorithm's independently derived output (all six, minutes + clock)", () => {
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
    expect(prayerClock(result.times.SHUROOQ)).toBe("06:51");
    expect(prayerClock(result.times.DHUHR)).toBe("12:16");
    expect(prayerClock(result.times.ASR)).toBe("15:20");
    expect(prayerClock(result.times.MAGHRIB)).toBe("17:41");
    expect(prayerClock(result.times.ISHA)).toBe("19:11");
  });

  it("the seasonal contrast anchors — Riyadh at the summer solstice and Mecca at the March equinox", () => {
    const riyadhSolstice = prayerTimesForCity({
      year: 2026,
      month: 6,
      day: 21,
      city: PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === "SA")!,
    });
    expect(riyadhSolstice.times).toEqual({
      FAJR: 213,
      SHUROOQ: 304,
      DHUHR: 715,
      ASR: 916,
      MAGHRIB: 1125,
      ISHA: 1215,
    });
    expect(prayerClock(riyadhSolstice.times.FAJR)).toBe("03:33");
    expect(prayerClock(riyadhSolstice.times.MAGHRIB)).toBe("18:45");

    const meccaEquinox = prayerTimesForCity({ year: 2026, month: 3, day: 20, city: MECCA });
    expect(meccaEquinox.times).toEqual({
      FAJR: 310,
      SHUROOQ: 386,
      DHUHR: 749,
      ASR: 954,
      MAGHRIB: 1112,
      ISHA: 1202,
    });
    expect(prayerClock(meccaEquinox.times.DHUHR)).toBe("12:29");
  });

  it("the regional anchors — Sana'a (below the interval band), Cairo (winter offset), Amman", () => {
    const sanaa = prayerTimesForCity({
      year: 2026,
      month: 6,
      day: 21,
      city: PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === "YE")!,
    });
    expect(sanaa.times).toEqual({
      FAJR: 250,
      SHUROOQ: 333,
      DHUHR: 725,
      ASR: 930,
      MAGHRIB: 1116,
      ISHA: 1199,
    });
    expect(prayerClock(sanaa.times.ISHA)).toBe("19:59");

    const cairo = prayerTimesForCity({
      year: 2026,
      month: 12,
      day: 15,
      city: PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === "EG")!,
    });
    expect(cairo.times).toEqual({
      FAJR: 315,
      SHUROOQ: 403,
      DHUHR: 710,
      ASR: 878,
      MAGHRIB: 1017,
      ISHA: 1107,
    });
    expect(prayerClock(cairo.times.DHUHR)).toBe("11:50");

    const amman = prayerTimesForCity({
      year: 2026,
      month: 12,
      day: 15,
      city: PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === "JO")!,
    });
    expect(amman.times).toEqual({
      FAJR: 359,
      SHUROOQ: 449,
      DHUHR: 751,
      ASR: 916,
      MAGHRIB: 1054,
      ISHA: 1144,
    });
    expect(prayerClock(amman.times.FAJR)).toBe("05:59");
  });

  it("the leap-day anchor (2028-02-29) computes — the 365-day parameterization's honest residual stays inside the day", () => {
    const leapDay = prayerTimesForCity({ year: 2028, month: 2, day: 29, city: MECCA });
    expect(leapDay.times).toEqual({
      FAJR: 326,
      SHUROOQ: 402,
      DHUHR: 754,
      ASR: 955,
      MAGHRIB: 1105,
      ISHA: 1195,
    });
    expect(prayerClock(leapDay.times.DHUHR)).toBe("12:34");
  });

  it("the coordinate form matches the city form exactly (the city is only coordinates + the standard offset)", () => {
    const viaCity = prayerTimesForCity({ year: 2026, month: 12, day: 15, city: MECCA });
    const viaCoordinates = prayerTimesForDate({
      year: 2026,
      month: 12,
      day: 15,
      latitude: MECCA.latitude,
      longitude: MECCA.longitude,
      utcOffsetMinutes: MECCA.utcOffsetMinutes,
    });
    expect(viaCoordinates.times).toEqual(viaCity.times);
    expect(viaCoordinates.date).toEqual({ year: 2026, month: 12, day: 15 });
  });

  // -- (2) THE INVARIANTS ------------------------------------------------------------

  it("the schedule order holds on every shipped city across the seasonal extremes", () => {
    for (const city of [MECCA, ...PRAYER_REFERENCE_CITIES]) {
      for (const [year, month, day] of [
        [2026, 6, 21],
        [2026, 12, 15],
      ] as const) {
        const result = prayerTimesForCity({ year, month, day, city });
        let previous = -1;
        for (const { key } of PRAYER_NAMES) {
          expect(result.times[key]).toBeGreaterThan(previous);
          previous = result.times[key];
        }
      }
    }
  });

  it("the equinox symmetry — sunrise + sunset = 2 × the transit, on the ROUNDED minutes (Mecca 2026-03-20)", () => {
    const equinox = prayerTimesForCity({ year: 2026, month: 3, day: 20, city: MECCA });
    expect(equinox.times.SHUROOQ + equinox.times.MAGHRIB).toBe(2 * equinox.times.DHUHR);
  });

  it("the Isha interval rule — exactly Maghrib + 90 minutes INSIDE the convention's documented band", () => {
    const inBand = prayerTimesForCity({ year: 2026, month: 12, day: 15, city: MECCA });
    expect(inBand.times.ISHA - inBand.times.MAGHRIB).toBe(PRAYER_CONVENTION_ANGLES.ishaIntervalMinutes);

    // The band's own inclusive edge (48.5°N at the equinox, Mecca's
    // longitude/offset): the interval rule still applies.
    const bandEdge = prayerTimesForDate({
      year: 2026,
      month: 3,
      day: 20,
      latitude: PRAYER_ISHA_INTERVAL_BAND.maxAbsLatitude,
      longitude: MECCA.longitude,
      utcOffsetMinutes: MECCA.utcOffsetMinutes,
    });
    expect(bandEdge.times.ISHA - bandEdge.times.MAGHRIB).toBe(PRAYER_CONVENTION_ANGLES.ishaIntervalMinutes);
  });

  it("the Isha angular rule OUTSIDE the band — no 90-minute interval, the 18.5° depression (Sana'a + the band's far edge)", () => {
    // Sana'a (15.37°N) sits below the band: the depression rule applies.
    const sanaa = prayerTimesForCity({
      year: 2026,
      month: 6,
      day: 21,
      city: PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === "YE")!,
    });
    expect(sanaa.times.ISHA - sanaa.times.MAGHRIB).not.toBe(PRAYER_CONVENTION_ANGLES.ishaIntervalMinutes);
    expect(sanaa.times.ISHA - sanaa.times.MAGHRIB).toBeGreaterThan(0);

    // Just outside the band's edge (48.6°N at the equinox): the angular
    // rule gives a LATER Isha than the interval would.
    const outsideBand = prayerTimesForDate({
      year: 2026,
      month: 3,
      day: 20,
      latitude: PRAYER_ISHA_INTERVAL_BAND.maxAbsLatitude + 0.1,
      longitude: MECCA.longitude,
      utcOffsetMinutes: MECCA.utcOffsetMinutes,
    });
    expect(outsideBand.times.ISHA - outsideBand.times.MAGHRIB).not.toBe(PRAYER_CONVENTION_ANGLES.ishaIntervalMinutes);
    expect(outsideBand.times.ISHA - outsideBand.times.MAGHRIB).toBeGreaterThan(
      PRAYER_CONVENTION_ANGLES.ishaIntervalMinutes,
    );
  });

  it("a pure service: the same day computes identically twice (no clock, no locale, no store)", () => {
    const first = prayerTimesForCity({ year: 2026, month: 12, day: 15, city: MECCA });
    const second = prayerTimesForCity({ year: 2026, month: 12, day: 15, city: MECCA });
    expect(second).toEqual(first);
  });

  it("the offset shifts the whole schedule (the caller's UTC offset is the only clock input)", () => {
    const utcPlus3 = prayerTimesForDate({
      year: 2026,
      month: 12,
      day: 15,
      latitude: MECCA.latitude,
      longitude: MECCA.longitude,
      utcOffsetMinutes: 180,
    });
    const utcPlus4 = prayerTimesForDate({
      year: 2026,
      month: 12,
      day: 15,
      latitude: MECCA.latitude,
      longitude: MECCA.longitude,
      utcOffsetMinutes: 240,
    });
    for (const { key } of PRAYER_NAMES) {
      expect(utcPlus4.times[key] - utcPlus3.times[key]).toBe(60);
    }
  });

  // -- (3) THE EDGES — the typed refusals --------------------------------------------

  it("the polar day class refuses TYPED (the sun never reaches the required depression — never a guessed or wrapped time)", () => {
    // Tromsø-class latitude at the summer solstice: the sun never dips
    // to −18.5° (Fajr/Isha) nor crosses the rise/set line.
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
    try {
      prayerTimesForDate({
        year: 2026,
        month: 6,
        day: 21,
        latitude: 69.6492,
        longitude: 18.9553,
        utcOffsetMinutes: 120,
      });
    } catch (error) {
      const typed = error as PrayerTimesNotComputableError;
      // The base DomainError carries `details?` — the typed refusal's own
      // payload narrows it (the constructor always sets it here).
      const details = typed.details as { prayer: string; officialSourceUrl: string };
      expect(typed.code).toBe("PRAYER_TIMES_NOT_COMPUTABLE");
      expect(["FAJR", "SHUROOQ", "MAGHRIB", "ISHA"]).toContain(details.prayer);
      expect(details.officialSourceUrl).toBe(OFFICIAL_URL);
      expect(typed.message).toContain("REQUIRES_VERIFICATION");
    }
  });

  it("the input floor refuses TYPED — non-integer parts, a non-calendar date, a year outside the shipped range, the coordinate bounds", () => {
    const valid = { year: 2026, month: 12, day: 15, latitude: 21.4225, longitude: 39.8262, utcOffsetMinutes: 180 };
    expect(() => prayerTimesForDate({ ...valid, year: 2026.5 })).toThrow(PrayerTimesInputInvalidError);
    expect(() => prayerTimesForDate({ ...valid, month: 2, day: 30 })).toThrow(PrayerTimesInputInvalidError);
    expect(() => prayerTimesForDate({ ...valid, year: PRAYER_TIMES_FIRST_YEAR - 1 })).toThrow(PrayerTimesInputInvalidError);
    expect(() => prayerTimesForDate({ ...valid, year: PRAYER_TIMES_LAST_YEAR + 1 })).toThrow(PrayerTimesInputInvalidError);
    expect(() => prayerTimesForDate({ ...valid, latitude: 91 })).toThrow(PrayerTimesInputInvalidError);
    expect(() => prayerTimesForDate({ ...valid, latitude: -90.5 })).toThrow(PrayerTimesInputInvalidError);
    expect(() => prayerTimesForDate({ ...valid, longitude: -180 })).toThrow(PrayerTimesInputInvalidError);
    expect(() => prayerTimesForDate({ ...valid, longitude: 180.5 })).toThrow(PrayerTimesInputInvalidError);
    expect(() => prayerTimesForDate({ ...valid, utcOffsetMinutes: 900 })).toThrow(PrayerTimesInputInvalidError);
    try {
      prayerTimesForDate({ ...valid, month: 2, day: 30 });
    } catch (error) {
      expect((error as PrayerTimesInputInvalidError).code).toBe("PRAYER_TIMES_INPUT_INVALID");
    }
  });

  it("the next-prayer selection: the strict successor, the exact-time boundary, and the honest null past Isha", () => {
    const day = prayerTimesForCity({ year: 2026, month: 12, day: 15, city: MECCA });
    expect(nextPrayerFrom(day, 0)).toEqual({ prayer: "FAJR", atMinutes: 329 });
    expect(nextPrayerFrom(day, 300)).toEqual({ prayer: "FAJR", atMinutes: 329 });
    // At Fajr's own minute the next prayer is Shurooq (the strict successor).
    expect(nextPrayerFrom(day, 329)).toEqual({ prayer: "SHUROOQ", atMinutes: 411 });
    expect(nextPrayerFrom(day, 1150)).toEqual({ prayer: "ISHA", atMinutes: 1151 });
    // Past Isha the day's window is complete — null, never a wrap-around guess.
    expect(nextPrayerFrom(day, 1151)).toBeNull();
    expect(nextPrayerFrom(day, 1439)).toBeNull();
    // The input floor.
    expect(() => nextPrayerFrom(day, 1440)).toThrow(PrayerTimesInputInvalidError);
    expect(() => nextPrayerFrom(day, -1)).toThrow(PrayerTimesInputInvalidError);
    expect(() => nextPrayerFrom(day, Number.NaN)).toThrow(PrayerTimesInputInvalidError);
  });

  it("the clock formatter's own floor (00:00 … 23:59; out of range refuses typed)", () => {
    expect(prayerClock(0)).toBe("00:00");
    expect(prayerClock(736)).toBe("12:16");
    expect(prayerClock(1439)).toBe("23:59");
    expect(() => prayerClock(1440)).toThrow(PrayerTimesInputInvalidError);
    expect(() => prayerClock(-1)).toThrow(PrayerTimesInputInvalidError);
  });

  // -- (4) THE DISCIPLINE — the marker, the source, the usage policy ------------------

  it("every computed result carries the REQUIRES_VERIFICATION method marker + the official source pointer", () => {
    const result = prayerTimesForCity({ year: 2026, month: 12, day: 15, city: MECCA });
    expect(result.method.requiresVerification).toBe(true);
    expect(result.method.officialSource.url).toBe(OFFICIAL_URL);
    expect(result.method.officialSource.status).toBe("REQUIRES_VERIFICATION");
    expect(result.method.officialSource.urlStatus).toBe("BASELINE_DOMAIN_REQUIRES_VERIFICATION");
  });

  it("the metadata surface discloses the convention, the accuracy class, the official source, and the D-11 usage policy", () => {
    const info = prayerTimesMethodInfo();
    expect(info.methodId).toBe(`umm-alqura-convention-v${PRAYER_TIMES_METHOD_VERSION}`);
    expect(info.method.status).toBe("REQUIRES_VERIFICATION");
    expect(info.method.parametersEn).toContain("18.5");
    expect(info.method.parametersEn).toContain("90 minutes");
    expect(info.method.parametersAr).toContain("18.5");
    expect(info.officialSource.url).toBe(OFFICIAL_URL);
    // D-11's own law, carried as metadata: hints only, never blocking.
    expect(info.usagePolicy.hintsOnly).toBe(true);
    expect(info.usagePolicy.blocksNothing).toBe(true);
    expect(info.accuracyClass.en).toContain("authoritative");
  });

  it("the capitals table: nine country rows + the DEFAULT Mecca; the tenant country resolves, unknown/null falls to Mecca (never a guess)", () => {
    expect(PRAYER_REFERENCE_CITIES).toHaveLength(9);
    expect(PRAYER_REFERENCE_CITIES.map((city) => city.countryCode)).toEqual([
      "SA", "AE", "BH", "KW", "QA", "OM", "YE", "JO", "EG",
    ]);
    expect(MECCA.cityEn).toBe("Mecca");
    expect(prayerReferenceCityForCountry("SA").cityEn).toBe("Riyadh");
    expect(prayerReferenceCityForCountry("sa").cityEn).toBe("Riyadh");
    expect(prayerReferenceCityForCountry("YE").cityEn).toBe("Sana'a");
    expect(prayerReferenceCityForCountry("EG").cityEn).toBe("Cairo");
    expect(prayerReferenceCityForCountry("US")).toEqual(MECCA);
    expect(prayerReferenceCityForCountry(null)).toEqual(MECCA);
    expect(prayerReferenceCityForCountry("  jo ").cityEn).toBe("Amman");
  });
});
