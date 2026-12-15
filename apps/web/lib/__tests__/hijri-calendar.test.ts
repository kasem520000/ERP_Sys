import { describe, expect, it } from "vitest";

/**
 * PHASE-063 (W-232 — T-02, D-03): THE CLIENT-SIDE MIRROR'S OWN SUITE —
 * the copy-honesty pins. The authoritative implementation lives in the
 * API (W-231's umm-alqura service + its 18-test round-trip suite over
 * the FULL 57,053-day shipped range); apps/web CANNOT import it (the
 * DEPENDENCY_RULES §3 boundary — the violation fixture proves the lint
 * enforces it), so this mirror reproduces it verbatim and these tests
 * pin the mirror against the PUBLISHED CONSTANTS the API suite itself
 * asserts (the anchors + the boundary pins + the refusal shapes): if
 * either side drifts, these pins break loudly (the mirror law).
 */
import {
  HIJRI_MONTH_NAMES,
  UMM_ALQURA_OFFICIAL_SOURCE,
  UMM_ALQURA_TABLE_FIRST_AH,
  UMM_ALQURA_TABLE_LAST_AH,
  UmmAlQuraOutsideShippedTableError,
  calendarPreferenceOf,
  effectiveCalendarPreference,
  gregorianDateOf,
  hijriDateLabel,
  hijriMonthBounds,
  toHijri,
  ummAlQuraCalendarInfo,
} from "../../lib/hijri-calendar";

describe("PHASE-063 W-232 the Umm al-Qura client mirror — the published anchor pins", () => {
  it("the two cross-verified public anchors convert EXACTLY (1 Muharram 1400 = 1979-11-21 · 1 Ramadan 1442 = 2021-04-13)", () => {
    const muharram1400 = toHijri("1979-11-21");
    expect(muharram1400.hijri).toEqual({
      ah: 1400,
      month: 1,
      day: 1,
      monthNameEn: "Muharram",
      monthNameAr: "محرم",
    });
    // The month's 1st is an EDGE day — the marker must be present.
    expect(muharram1400.edgeMarker?.requiresVerification).toBe(true);
    expect(muharram1400.edgeMarker?.reason).toBe("MONTH_BOUNDARY");

    const ramadan1442 = toHijri("2021-04-13");
    expect(ramadan1442.hijri.ah).toBe(1442);
    expect(ramadan1442.hijri.month).toBe(9);
    expect(ramadan1442.hijri.day).toBe(1);
    expect(ramadan1442.hijri.monthNameEn).toBe("Ramadan");
    expect(ramadan1442.hijri.monthNameAr).toBe("رمضان");
    expect(ramadan1442.edgeMarker?.requiresVerification).toBe(true);
  });

  it("the shipped table's boundary regression pins (1340-01-01 = 1921-09-04 · 1500-12-29 = 2077-11-16)", () => {
    const first = toHijri("1921-09-04");
    expect(first.hijri.ah).toBe(UMM_ALQURA_TABLE_FIRST_AH);
    expect(first.hijri.month).toBe(1);
    expect(first.hijri.day).toBe(1);

    const last = toHijri("2077-11-16");
    expect(last.hijri.ah).toBe(UMM_ALQURA_TABLE_LAST_AH);
    expect(last.hijri.month).toBe(12);
    expect(last.hijri.day).toBe(29);
    // The last day of the last month is an EDGE day — the marker must
    // be present (the marker renders wherever a Hijri date renders).
    expect(last.edgeMarker?.requiresVerification).toBe(true);
  });

  it("mid-month days NEVER carry the edge marker (the honest boundary class)", () => {
    // 2021-04-20 = mid-Ramadan 1442 (the month runs 2021-04-13 … 2021-05-11).
    const mid = toHijri("2021-04-20");
    expect(mid.hijri.day).toBe(8);
    expect(mid.edgeMarker).toBeNull();
  });

  it("the table's own row count (161 years × 12 months — the shipped table's shape)", () => {
    // 1932 covered months; the first row's first date and the final
    // month's bounds stay pinned (the copy-honesty floor).
    const firstMonth = hijriMonthBounds(1340, 1);
    expect(firstMonth.startIso).toBe("1921-09-04");
    const lastMonth = hijriMonthBounds(1500, 12);
    expect(lastMonth.endIso).toBe("2077-11-16");
    expect(HIJRI_MONTH_NAMES).toHaveLength(12);
  });
});

describe("PHASE-063 W-232 the typed range refusals (never an extrapolated guess)", () => {
  it("REFUSES a Gregorian date below the shipped range with the shipped range + the official-source pointer", () => {
    let caught: unknown = null;
    try {
      toHijri("1900-01-01");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(UmmAlQuraOutsideShippedTableError);
    const refusal = caught as UmmAlQuraOutsideShippedTableError;
    expect(refusal.code).toBe("UMM_ALQURA_OUTSIDE_SHIPPED_TABLE");
    expect(refusal.message).toContain("1900-01-01");
    expect(refusal.message).toContain("1921-09-04");
    expect(refusal.message).toContain("2077-11-16");
    expect(refusal.message).toContain(UMM_ALQURA_OFFICIAL_SOURCE.url);
    const details = refusal.details as Record<string, unknown>;
    expect(details.direction).toBe("GREGORIAN_TO_HIJRI");
    expect(details.officialSourceUrl).toBe("https://www.ummulqura.org.sa/");
  });

  it("REFUSES a Gregorian date above the shipped range (the same typed shape)", () => {
    expect(() => toHijri("2078-01-01")).toThrowError(UmmAlQuraOutsideShippedTableError);
  });

  it("REFUSES a malformed calendar date (2021-02-30) — the validation floor, never a guess", () => {
    let caught: unknown = null;
    try {
      toHijri("2021-02-30");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Error);
    expect((caught as { code: string }).code).toBe("UMM_ALQURA_INPUT_INVALID");
  });

  it("hijriMonthBounds refuses years outside the shipped table (the filter's own floor)", () => {
    expect(() => hijriMonthBounds(1339, 1)).toThrowError(UmmAlQuraOutsideShippedTableError);
    expect(() => hijriMonthBounds(1501, 1)).toThrowError(UmmAlQuraOutsideShippedTableError);
    expect(() => hijriMonthBounds(1447, 13)).toThrowError(/^Umm al-Qura conversion refused/);
  });
});

describe("PHASE-063 W-232 hijriMonthBounds — the period-filter handoff (D-02: windows onto the EXISTING Gregorian periods)", () => {
  it("Ramadan 1442's window is exactly the SHIPPED TABLE's own span (2021-04-13 … 2021-05-12, 30 days — the API spec's own pin)", () => {
    // The mirror-law pin: the shipped TABULAR table's Ramadan 1442 runs
    // 30 days (Shawwal 1442 starts 2021-05-13 in the construction's
    // output); the real-world Umm al-Qura 29-day span (ending
    // 2021-05-11) is exactly the documented ±1-day month-boundary
    // divergence class the REQUIRES_VERIFICATION marker carries — the
    // START 2021-04-13 is the cross-verified public anchor both agree
    // on (the API spec pins this exact window: endIso 2021-05-12).
    const bounds = hijriMonthBounds(1442, 9);
    expect(bounds.ah).toBe(1442);
    expect(bounds.month).toBe(9);
    expect(bounds.monthNameEn).toBe("Ramadan");
    expect(bounds.monthNameAr).toBe("رمضان");
    expect(bounds.startIso).toBe("2021-04-13");
    expect(bounds.endIso).toBe("2021-05-12");
    expect(bounds.lengthDays).toBe(30);
  });

  it("the window's own start/end days convert BACK to the same Hijri month (the round-trip identity at the bounds)", () => {
    const bounds = hijriMonthBounds(1447, 5);
    const start = toHijri(bounds.startIso);
    const end = toHijri(bounds.endIso);
    expect(start.hijri.ah).toBe(1447);
    expect(start.hijri.month).toBe(5);
    expect(end.hijri.ah).toBe(1447);
    expect(end.hijri.month).toBe(5);
    expect(start.hijri.day).toBe(1);
    expect(end.hijri.day).toBe(bounds.lengthDays);
  });
});

describe("PHASE-063 W-232 the metadata surface + the render helpers", () => {
  it("ummAlQuraCalendarInfo carries the shipped range, the REQUIRES_VERIFICATION provenance, the official source, and the edge policy", () => {
    const info = ummAlQuraCalendarInfo();
    expect(info.tableId).toBe("umm-alqura-tabular-v1");
    expect(info.shippedRange.firstHijri).toBe("1340-01-01");
    expect(info.shippedRange.lastHijri).toBe("1500-12-29");
    expect(info.shippedRange.firstGregorian).toBe("1921-09-04");
    expect(info.shippedRange.lastGregorian).toBe("2077-11-16");
    expect(info.shippedRange.hijriYears).toBe(161);
    expect(info.shippedRange.months).toBe(1932);
    expect(info.shippedRange.gregorianDays).toBe(57053);
    expect(info.provenance.status).toBe("REQUIRES_VERIFICATION");
    expect(info.provenance.methodEn).toContain("tabular");
    expect(info.provenance.methodAr).toContain("الجدولي");
    expect(info.officialSource.url).toBe("https://www.ummulqura.org.sa/");
    expect(info.officialSource.urlStatus).toBe("BASELINE_DOMAIN_REQUIRES_VERIFICATION");
    expect(info.edgePolicy.marker).toBe("REQUIRES_VERIFICATION");
    expect(info.edgePolicy.appliesTo).toBe("hijri-month-boundary-days");
    expect(info.edgePolicy.refusalOutsideShippedRange).toBe(true);
  });

  it("hijriDateLabel renders the canonical label with the month name in the active locale", () => {
    const conversion = toHijri("2021-04-20");
    expect(hijriDateLabel(conversion, "ar")).toBe("08 رمضان 1442هـ");
    expect(hijriDateLabel(conversion, "en")).toBe("08 Ramadan 1442هـ");
  });

  it("gregorianDateOf truncates timestamps to the date plane's canonical form; null/short values return null", () => {
    expect(gregorianDateOf("2026-12-15T08:15:00Z")).toBe("2026-12-15");
    expect(gregorianDateOf("2026-12-15")).toBe("2026-12-15");
    expect(gregorianDateOf(null)).toBeNull();
    expect(gregorianDateOf("")).toBeNull();
    expect(gregorianDateOf("2026")).toBeNull();
  });
});

describe("PHASE-063 W-232 the preference plane (D-02 + D-12)", () => {
  it("calendarPreferenceOf accepts the three legal members and falls back to the column's DEFAULT 'dual'", () => {
    expect(calendarPreferenceOf("gregorian")).toBe("gregorian");
    expect(calendarPreferenceOf("hijri")).toBe("hijri");
    expect(calendarPreferenceOf("dual")).toBe("dual");
    // The honest fallback — anything else (a missing row, a corrupt
    // value) is the column's own DEFAULT, never a crash.
    expect(calendarPreferenceOf("julian")).toBe("dual");
    expect(calendarPreferenceOf(undefined)).toBe("dual");
    expect(calendarPreferenceOf(null)).toBe("dual");
  });

  it("effectiveCalendarPreference gates the family on the localization.hijri flag (the fail-closed floor)", () => {
    expect(effectiveCalendarPreference(true, "dual")).toBe("dual");
    expect(effectiveCalendarPreference(true, "hijri")).toBe("hijri");
    expect(effectiveCalendarPreference(true, "gregorian")).toBe("gregorian");
    // A tenant without the flag renders Gregorian-only regardless of
    // the stored preference (the flag gates the FAMILY).
    expect(effectiveCalendarPreference(false, "dual")).toBe("gregorian");
    expect(effectiveCalendarPreference(false, "hijri")).toBe("gregorian");
  });
});
