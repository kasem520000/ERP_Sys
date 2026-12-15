import { describe, expect, it } from "vitest";

import { HijriDateInvalidError, UmmAlQuraOutsideShippedTableError } from "../domain/localization-errors";
import {
  ISLAMIC_EPOCH_DN,
  daysFromCivil,
  generateMonthStartRows,
  hijriMonthStartDn,
  hijriYearStartDn,
  islamicLeapYear,
  isoFromDays,
} from "../domain/umm-alqura-construction";
import {
  HIJRI_MONTH_NAMES,
  UMM_ALQURA_END_EXCLUSIVE_ISO,
  UMM_ALQURA_MONTH_STARTS,
  UMM_ALQURA_OFFICIAL_SOURCE,
  UMM_ALQURA_TABLE_FIRST_AH,
} from "../domain/umm-alqura-data";
import {
  hijriMonthBounds,
  toGregorian,
  toHijri,
  ummAlQuraCalendarInfo,
} from "../domain/umm-alqura";

/**
 * PHASE-063 (W-231 — T-01): THE UMM AL-QURA ROUND-TRIP SUITE — the
 * acceptance criterion #2's own letter, read literally: "every date in
 * the shipped tabular range converts Gregorian → Hijri → Gregorian
 * identically, and edge dates carry the REQUIRES_VERIFICATION marker
 * with the official source linked (DF-01)".
 *
 * THE FOUR ARMS:
 *   (1) THE PROVENANCE PROOF — the shipped table equals the
 *       documented arithmetic construction's output for EVERY month
 *       of the range (the machine-checked honesty: no fabricated
 *       data, no paste slip, no silent edit can survive this).
 *   (2) THE FULL-RANGE ROUND-TRIP — every covered Hijri date
 *       (both directions) and every covered Gregorian day, exact
 *       identity, all 57,053 days.
 *   (3) THE KNOWN ANCHORS — the published epoch constant cross-proof
 *       + the cross-verified public dates + the shipped table's own
 *       boundary regression pins.
 *   (4) THE EDGES — the REQUIRES_VERIFICATION month-boundary markers
 *       (with the official source linked) + the typed refusals
 *       outside the shipped range (never extrapolation) + the input
 *       validation floor.
 */

const OFFICIAL_URL = UMM_ALQURA_OFFICIAL_SOURCE.url;

describe("PHASE-063 W-231 — the Umm al-Qura round-trip suite (T-01, DF-01)", () => {
  // -- (1) THE PROVENANCE PROOF ---------------------------------------------------

  it("the shipped table IS the documented construction's output — every month of 1340–1500 AH (no fabricated data, no paste slip)", () => {
    expect(generateMonthStartRows(1340, 1500)).toEqual(UMM_ALQURA_MONTH_STARTS);
    expect(UMM_ALQURA_MONTH_STARTS.length).toBe(161);
    for (const row of UMM_ALQURA_MONTH_STARTS) {
      expect(row.length).toBe(12);
    }
  });

  it("the end sentinel is 1 Muharram 1501 AH — the contiguity proof (the table's last day + 1)", () => {
    expect(UMM_ALQURA_END_EXCLUSIVE_ISO).toBe(isoFromDays(hijriYearStartDn(1501)));
    expect(UMM_ALQURA_END_EXCLUSIVE_ISO).toBe("2077-11-17");
  });

  it("the shipped table's structural invariants — 29/30-day months, 354/355-day years, the arithmetic leap rule", () => {
    for (let i = 0; i < UMM_ALQURA_MONTH_STARTS.length; i += 1) {
      const ah = UMM_ALQURA_TABLE_FIRST_AH + i;
      const row = UMM_ALQURA_MONTH_STARTS[i]!;
      const yearStart = daysFromCivilFromIso(row[0]!);
      expect(yearStart).toBe(hijriYearStartDn(ah));
      let cursor = yearStart;
      for (let month = 1; month <= 12; month += 1) {
        const start = daysFromCivilFromIso(row[month - 1]!);
        expect(start).toBe(cursor); // the months are contiguous, no gaps
        const length = month === 12 ? (islamicLeapYear(ah) ? 30 : 29) : month % 2 === 1 ? 30 : 29;
        cursor += length;
      }
      // the year's length (354 common, 355 leap) and the contiguity
      // with the next shipped year's start
      expect(cursor - yearStart).toBe(islamicLeapYear(ah) ? 355 : 354);
      const next = UMM_ALQURA_MONTH_STARTS[i + 1];
      if (next !== undefined) {
        expect(cursor).toBe(daysFromCivilFromIso(next[0]!));
      }
    }
  });

  // -- (2) THE FULL-RANGE ROUND-TRIP ------------------------------------------------

  it("EVERY Hijri date in the shipped range converts Hijri → Gregorian → Hijri identically (all 57,053 days)", () => {
    let checked = 0;
    for (let i = 0; i < UMM_ALQURA_MONTH_STARTS.length; i += 1) {
      const ah = UMM_ALQURA_TABLE_FIRST_AH + i;
      const row = UMM_ALQURA_MONTH_STARTS[i]!;
      const next = UMM_ALQURA_MONTH_STARTS[i + 1];
      for (let month = 1; month <= 12; month += 1) {
        const startDn = daysFromCivilFromIso(row[month - 1]!);
        // month 12's successor is the NEXT YEAR's 1 Muharram (the
        // next row's first ISO); only the final year's month 12 closes
        // against the end sentinel.
        const nextMonthDn =
          month < 12
            ? daysFromCivilFromIso(row[month]!)
            : next !== undefined
              ? daysFromCivilFromIso(next[0]!)
              : daysFromCivilFromIso(UMM_ALQURA_END_EXCLUSIVE_ISO);
        const length = nextMonthDn - startDn;
        for (let day = 1; day <= length; day += 1) {
          const forward = toGregorian({ ah, month, day });
          const back = toHijri(forward.gregorian.iso);
          expect(back.hijri.ah).toBe(ah);
          expect(back.hijri.month).toBe(month);
          expect(back.hijri.day).toBe(day);
          checked += 1;
        }
      }
    }
    expect(checked).toBe(57_053);
    expect(ummAlQuraCalendarInfo().shippedRange.gregorianDays).toBe(checked);
  });

  it("EVERY Gregorian day in the shipped range converts Gregorian → Hijri → Gregorian identically (both bounds included)", () => {
    const firstDn = daysFromCivilFromIso(UMM_ALQURA_MONTH_STARTS[0]![0]!);
    const lastDn = daysFromCivilFromIso(UMM_ALQURA_END_EXCLUSIVE_ISO) - 1;
    let checked = 0;
    for (let dn = firstDn; dn <= lastDn; dn += 1) {
      const iso = isoFromDays(dn);
      const forward = toHijri(iso);
      const back = toGregorian({
        ah: forward.hijri.ah,
        month: forward.hijri.month,
        day: forward.hijri.day,
      });
      expect(back.gregorian.iso).toBe(iso);
      checked += 1;
    }
    expect(checked).toBe(57_053);
  });

  // -- (3) THE KNOWN ANCHORS --------------------------------------------------------

  it("the published epoch anchor — 1 Muharram 1 AH = 19 July 622 CE proleptic Gregorian (= 16 July 622 CE Julian = JDN 1948440, the Dershowitz & Reingold constants cross-proving each other)", () => {
    expect(daysFromCivil(622, 7, 19)).toBe(ISLAMIC_EPOCH_DN);
    expect(isoFromDays(ISLAMIC_EPOCH_DN)).toBe("0622-07-19");
  });

  it("the cross-verified public anchors — 1 Muharram 1400 AH = 1979-11-21 and 1 Ramadan 1442 AH = 2021-04-13 (both directions, pinned)", () => {
    expect(toGregorian({ ah: 1400, month: 1, day: 1 }).gregorian.iso).toBe("1979-11-21");
    expect(toHijri("1979-11-21").hijri).toMatchObject({ ah: 1400, month: 1, day: 1 });
    expect(toGregorian({ ah: 1442, month: 9, day: 1 }).gregorian.iso).toBe("2021-04-13");
    expect(toHijri("2021-04-13").hijri).toMatchObject({ ah: 1442, month: 9, day: 1 });
    // the construction agrees with the shipped table at the anchors
    expect(isoFromDays(hijriMonthStartDn(1400, 1))).toBe("1979-11-21");
    expect(isoFromDays(hijriMonthStartDn(1442, 9))).toBe("2021-04-13");
  });

  it("the shipped table's boundary anchors (regression pins of the committed data — any edit to the table or the construction breaks loudly)", () => {
    expect(toGregorian({ ah: 1340, month: 1, day: 1 }).gregorian.iso).toBe("1921-09-04");
    expect(toHijri("1921-09-04").hijri).toMatchObject({ ah: 1340, month: 1, day: 1 });
    expect(toGregorian({ ah: 1500, month: 12, day: 29 }).gregorian.iso).toBe("2077-11-16");
    expect(toHijri("2077-11-16").hijri).toMatchObject({ ah: 1500, month: 12, day: 29 });
  });

  // -- (4a) THE REQUIRES_VERIFICATION EDGE MARKERS -----------------------------------

  it("month-boundary days carry the REQUIRES_VERIFICATION marker with the official source linked — in BOTH directions", () => {
    const dayOne = toGregorian({ ah: 1400, month: 1, day: 1 });
    expect(dayOne.edgeMarker).toEqual({
      requiresVerification: true,
      reason: "MONTH_BOUNDARY",
      officialSource: UMM_ALQURA_OFFICIAL_SOURCE,
    });
    const lastDay = toGregorian({ ah: 1400, month: 1, day: 30 }); // Muharram 1400 has 30 days
    expect(lastDay.gregorian.iso).toBe("1979-12-20");
    expect(lastDay.edgeMarker?.requiresVerification).toBe(true);
    expect(lastDay.edgeMarker?.officialSource.url).toBe(OFFICIAL_URL);
    const midMonth = toGregorian({ ah: 1400, month: 1, day: 15 });
    expect(midMonth.edgeMarker).toBeNull();
    // the Gregorian→Hijri direction carries the same marker discipline
    expect(toHijri("1979-11-21").edgeMarker?.reason).toBe("MONTH_BOUNDARY");
    expect(toHijri("1979-11-21").edgeMarker?.officialSource.url).toBe(OFFICIAL_URL);
    expect(toHijri("1979-12-05").edgeMarker).toBeNull(); // 1 Muharram + 14 days
  });

  it("EVERY month-boundary day of the shipped range carries the marker (the full-range edge sweep)", () => {
    for (let i = 0; i < UMM_ALQURA_MONTH_STARTS.length; i += 1) {
      const row = UMM_ALQURA_MONTH_STARTS[i]!;
      const next = UMM_ALQURA_MONTH_STARTS[i + 1];
      for (let month = 1; month <= 12; month += 1) {
        const startDn = daysFromCivilFromIso(row[month - 1]!);
        const nextMonthDn =
          month < 12
            ? daysFromCivilFromIso(row[month]!)
            : next !== undefined
              ? daysFromCivilFromIso(next[0]!)
              : daysFromCivilFromIso(UMM_ALQURA_END_EXCLUSIVE_ISO);
        const length = nextMonthDn - startDn;
        expect(toHijri(isoFromDays(startDn)).edgeMarker?.reason).toBe("MONTH_BOUNDARY");
        expect(toHijri(isoFromDays(startDn + length - 1)).edgeMarker?.reason).toBe("MONTH_BOUNDARY");
        if (length >= 3) {
          expect(toHijri(isoFromDays(startDn + 1)).edgeMarker).toBeNull();
        }
      }
    }
  });

  // -- (4b) THE TYPED RANGE REFUSALS (never extrapolation) ----------------------------

  it("a Gregorian day BEFORE the shipped range is refused with the typed REQUIRES_VERIFICATION error carrying the range + the official source — never extrapolated", () => {
    const error = capture(() => toHijri("1921-09-03"));
    expect(error).toBeInstanceOf(UmmAlQuraOutsideShippedTableError);
    const refusal = error as UmmAlQuraOutsideShippedTableError;
    expect(refusal.code).toBe("UMM_ALQURA_OUTSIDE_SHIPPED_TABLE");
    expect(refusal.details).toMatchObject({
      direction: "GREGORIAN_TO_HIJRI",
      requested: "1921-09-03",
      officialSourceUrl: OFFICIAL_URL,
    });
    expect(refusal.message).toContain(OFFICIAL_URL);
    expect(refusal.message).toContain("REQUIRES_VERIFICATION");
    expect(capture(() => toHijri("1900-01-01"))).toBeInstanceOf(UmmAlQuraOutsideShippedTableError);
  });

  it("a Gregorian day AFTER the shipped range is refused the same way — never extrapolated", () => {
    const error = capture(() => toHijri("2077-11-17")); // 1 Muharram 1501 AH itself
    expect(error).toBeInstanceOf(UmmAlQuraOutsideShippedTableError);
    expect(capture(() => toHijri("2100-01-01"))).toBeInstanceOf(UmmAlQuraOutsideShippedTableError);
  });

  it("a Hijri date outside 1340–1500 AH is refused with the typed error — both the year-before and the year-after", () => {
    const before = capture(() => toGregorian({ ah: 1339, month: 12, day: 29 }));
    expect(before).toBeInstanceOf(UmmAlQuraOutsideShippedTableError);
    expect((before as UmmAlQuraOutsideShippedTableError).details).toMatchObject({
      direction: "HIJRI_TO_GREGORIAN",
      requested: "1339-12-29 AH",
    });
    const after = capture(() => toGregorian({ ah: 1501, month: 1, day: 1 }));
    expect(after).toBeInstanceOf(UmmAlQuraOutsideShippedTableError);
    expect((after as UmmAlQuraOutsideShippedTableError).message).toContain(OFFICIAL_URL);
  });

  // -- (4c) THE INPUT VALIDATION FLOOR -----------------------------------------------

  it("malformed Gregorian inputs are the typed validation refusal — never a guessed conversion", () => {
    for (const bad of ["not-a-date", "2021-02-30", "2021-13-01", "2021-4-13", "21-04-13", ""]) {
      const error = capture(() => toHijri(bad));
      expect(error).toBeInstanceOf(HijriDateInvalidError);
      expect((error as HijriDateInvalidError).code).toBe("UMM_ALQURA_INPUT_INVALID");
    }
  });

  it("Hijri inputs outside the calendar's own shape are the typed validation refusal", () => {
    expect(capture(() => toGregorian({ ah: 1442, month: 13, day: 1 }))).toBeInstanceOf(
      HijriDateInvalidError,
    );
    expect(capture(() => toGregorian({ ah: 1442, month: 0, day: 1 }))).toBeInstanceOf(
      HijriDateInvalidError,
    );
    expect(capture(() => toGregorian({ ah: 1442, month: 9, day: 31 }))).toBeInstanceOf(
      HijriDateInvalidError, // Ramadan 1442 has 30 days in the shipped table
    );
    expect(capture(() => toGregorian({ ah: 1442, month: 9, day: 0 }))).toBeInstanceOf(
      HijriDateInvalidError,
    );
    expect(capture(() => toGregorian({ ah: 1442.5, month: 9, day: 1 }))).toBeInstanceOf(
      HijriDateInvalidError,
    );
  });

  // -- (5) THE CANONICAL DATA + THE IN-PRODUCT METADATA SURFACE ------------------------

  it("the canonical Hijri month names (AR/EN) ride the conversion results", () => {
    expect(HIJRI_MONTH_NAMES.length).toBe(12);
    expect(HIJRI_MONTH_NAMES[8]).toEqual({ month: 9, nameEn: "Ramadan", nameAr: "رمضان" });
    const result = toHijri("2021-04-13");
    expect(result.hijri.monthNameEn).toBe("Ramadan");
    expect(result.hijri.monthNameAr).toBe("رمضان");
  });

  it("hijriMonthBounds — the W-232 period-filter handoff (the month's Gregorian window, table-derived)", () => {
    const ramadan1442 = hijriMonthBounds(1442, 9);
    expect(ramadan1442).toEqual({
      ah: 1442,
      month: 9,
      monthNameEn: "Ramadan",
      monthNameAr: "رمضان",
      startIso: "2021-04-13",
      endIso: "2021-05-12",
      lengthDays: 30,
    });
    expect(capture(() => hijriMonthBounds(1339, 1))).toBeInstanceOf(
      UmmAlQuraOutsideShippedTableError,
    );
    expect(capture(() => hijriMonthBounds(1501, 1))).toBeInstanceOf(
      UmmAlQuraOutsideShippedTableError,
    );
    expect(capture(() => hijriMonthBounds(1442, 13))).toBeInstanceOf(HijriDateInvalidError);
  });

  it("ummAlQuraCalendarInfo — the in-product API metadata surface (the shipped range, the provenance, the official source, the edge policy)", () => {
    const info = ummAlQuraCalendarInfo();
    expect(info.tableId).toBe("umm-alqura-tabular-v1");
    expect(info.tableVersion).toBe(1);
    expect(info.shippedRange).toEqual({
      firstHijri: "1340-01-01",
      lastHijri: "1500-12-29",
      firstGregorian: "1921-09-04",
      lastGregorian: "2077-11-16",
      hijriYears: 161,
      months: 1932,
      gregorianDays: 57_053,
    });
    expect(info.provenance.status).toBe("REQUIRES_VERIFICATION");
    expect(info.provenance.methodEn).toContain("arithmetic");
    expect(info.provenance.methodEn).toContain("not a copy of the KACST publication");
    expect(info.officialSource.url).toBe(OFFICIAL_URL);
    expect(info.officialSource.status).toBe("REQUIRES_VERIFICATION");
    expect(info.edgePolicy).toEqual({
      marker: "REQUIRES_VERIFICATION",
      appliesTo: "hijri-month-boundary-days",
      refusalOutsideShippedRange: true,
    });
  });
});

// -- the local helpers ---------------------------------------------------------------

function daysFromCivilFromIso(iso: string): number {
  const [year, month, day] = iso.split("-");
  return daysFromCivil(Number(year), Number(month), Number(day));
}

function capture(act: () => unknown): unknown {
  try {
    act();
  } catch (error) {
    return error;
  }
  throw new Error("the act was expected to throw");
}
