import { describe, expect, it } from "vitest";

/**
 * PHASE-063 (W-232 — T-02, D-02/D-03): THE HIJRI PERIOD-FILTER
 * HELPERS' OWN LAWS — the mapping of Hijri month windows ONTO THE
 * EXISTING Gregorian fiscal periods (overlap semantics, never a
 * re-derivation — D-02: never a second fiscal engine), the window
 * labels (single month · same-year span · cross-year span), and the
 * honest refusals outside the shipped tabular range.
 */
import {
  fiscalPeriodsOverlappingHijriMonth,
  hijriMonthAsDateRange,
  hijriWindowLabelOf,
} from "../../lib/hijri-period";
import {
  UMM_ALQURA_TABLE_FIRST_AH,
  UMM_ALQURA_TABLE_LAST_AH,
  UmmAlQuraOutsideShippedTableError,
} from "../../lib/hijri-calendar";

describe("PHASE-063 W-232 hijriWindowLabelOf — the PP-09 closing labels' engine", () => {
  it("a Gregorian month inside ONE Hijri month labels with that month alone (the common fiscal-period case)", () => {
    // 2026-02-01 … 2026-02-28 falls inside Sha'ban 1447 in the shipped
    // tabular table (1447-08 = 2026-01-20 … 2026-02-17; the rest rides
    // Ramadan 1447 = 2026-02-18 … 2026-03-19 — see the next test).
    // The whole Gregorian MONTH 2026-02 actually spans TWO Hijri months.
    const label = hijriWindowLabelOf("2026-01-20", "2026-02-17", "ar");
    expect(label).not.toBeNull();
    expect(label?.label).toBe("شعبان 1447هـ");
    expect(label?.monthsSpanned).toBe(1);
    // Both endpoints are month-boundary days (the 1st and the last).
    expect(label?.boundaryTouched).toBe(true);
    const en = hijriWindowLabelOf("2026-01-20", "2026-02-17", "en");
    expect(en?.label).toBe("Sha'ban 1447 AH");
  });

  it("a Gregorian fiscal period spanning TWO Hijri months of the same year labels with the span", () => {
    // 2026-02-01 … 2026-02-28: Sha'ban 1447 (from 2026-01-20) and
    // Ramadan 1447 (from 2026-02-18) — the honest span label.
    const label = hijriWindowLabelOf("2026-02-01", "2026-02-28", "ar");
    expect(label?.label).toBe("شعبان – رمضان 1447هـ");
    expect(label?.monthsSpanned).toBe(2);
    const en = hijriWindowLabelOf("2026-02-01", "2026-02-28", "en");
    expect(en?.label).toBe("Sha'ban–Ramadan 1447 AH");
    expect(en?.monthsSpanned).toBe(2);
  });

  it("a window spanning Hijri years labels with BOTH years (the year-crossing close)", () => {
    // Dhu al-Hijjah 1447 (2026-05-18 … 2026-06-16) … Muharram 1448
    // (2026-06-17 … 2026-07-16) in the shipped table.
    const label = hijriWindowLabelOf("2026-05-18", "2026-07-16", "ar");
    expect(label?.label).toBe("ذو الحجة 1447هـ – محرم 1448هـ");
    expect(label?.monthsSpanned).toBe(2);
    const en = hijriWindowLabelOf("2026-05-18", "2026-07-16", "en");
    expect(en?.label).toBe("Dhu al-Hijjah 1447 AH – Muharram 1448 AH");
  });

  it("a full fiscal year labels with its twelve months (the year-picker's own case)", () => {
    // Muharram 1447 … Dhu al-Hijjah 1447 = 2025-06-27 … 2026-06-16.
    const label = hijriWindowLabelOf("2025-06-27", "2026-06-16", "ar");
    expect(label?.label).toBe("محرم – ذو الحجة 1447هـ");
    expect(label?.monthsSpanned).toBe(12);
  });

  it("a window OUTSIDE the shipped table returns the honest null — never a fabricated label", () => {
    // 1900-01-01 … 1900-12-31: before the shipped range (1921-09-04).
    expect(hijriWindowLabelOf("1900-01-01", "1900-12-31", "ar")).toBeNull();
    // 2080-01-01 … 2080-12-31: after the shipped range (2077-11-16).
    expect(hijriWindowLabelOf("2080-01-01", "2080-12-31", "en")).toBeNull();
    // A mixed window with one endpoint outside: null too.
    expect(hijriWindowLabelOf("1900-01-01", "2026-02-28", "ar")).toBeNull();
  });

  it("a malformed window (end before start) returns the honest null", () => {
    expect(hijriWindowLabelOf("2026-02-28", "2026-02-01", "ar")).toBeNull();
  });
});

describe("PHASE-063 W-232 fiscalPeriodsOverlappingHijriMonth — the Hijri range mapped ONTO the EXISTING periods", () => {
  const PERIODS = [
    { id: "p1", name: "FY2026-01", startDate: "2026-01-01", endDate: "2026-01-31" },
    { id: "p2", name: "FY2026-02", startDate: "2026-02-01", endDate: "2026-02-28" },
    { id: "p3", name: "FY2026-03", startDate: "2026-03-01", endDate: "2026-03-31" },
  ] as const;

  it("the periods OVERLAPPING the Hijri month's window are selected — the existing periods only filtered, never re-derived", () => {
    // Sha'ban 1447 = 2026-01-20 … 2026-02-17: overlaps p1 AND p2.
    const overlapping = fiscalPeriodsOverlappingHijriMonth(1447, 8, PERIODS);
    expect(overlapping.map((p) => p.id)).toEqual(["p1", "p2"]);
    // The window's own bounds are untouched — the filter never mutates.
    expect(PERIODS).toHaveLength(3);
  });

  it("a Hijri month fully inside ONE fiscal period selects that period alone", () => {
    // Ramadan 1447 = 2026-02-18 … 2026-03-19: overlaps p2 AND p3.
    const overlapping = fiscalPeriodsOverlappingHijriMonth(1447, 9, PERIODS);
    expect(overlapping.map((p) => p.id)).toEqual(["p2", "p3"]);
    // Jumada al-Ula 1447 = 2025-10-23 … 2025-11-21: NO overlap.
    expect(fiscalPeriodsOverlappingHijriMonth(1447, 5, PERIODS)).toEqual([]);
  });

  it("the boundary law: a period touching only the window's FIRST or LAST day still overlaps (inclusive semantics)", () => {
    // Muharram 1447 = 2025-06-27 … 2025-07-26; a period that ends
    // exactly 2025-06-27 (the window's first day) overlaps.
    const edge = [
      { id: "edge", name: "EDGE", startDate: "2025-05-01", endDate: "2025-06-27" },
    ];
    expect(fiscalPeriodsOverlappingHijriMonth(1447, 1, edge)).toHaveLength(1);
    const edgeLast = [
      { id: "edge2", name: "EDGE2", startDate: "2025-07-26", endDate: "2025-08-31" },
    ];
    expect(fiscalPeriodsOverlappingHijriMonth(1447, 1, edgeLast)).toHaveLength(1);
    const noOverlap = [
      { id: "no", name: "NO", startDate: "2026-01-01", endDate: "2026-01-31" },
    ];
    expect(fiscalPeriodsOverlappingHijriMonth(1447, 1, noOverlap)).toEqual([]);
  });

  it("a Hijri year outside the shipped table REFUSES typed (the filter's own floor, never a guessed window)", () => {
    expect(() => fiscalPeriodsOverlappingHijriMonth(1339, 1, PERIODS)).toThrowError(
      UmmAlQuraOutsideShippedTableError,
    );
    expect(() => fiscalPeriodsOverlappingHijriMonth(1501, 1, PERIODS)).toThrowError(
      UmmAlQuraOutsideShippedTableError,
    );
    expect(() => fiscalPeriodsOverlappingHijriMonth(1447, 13, PERIODS)).toThrowError(
      /month must be 1–12/,
    );
  });
});

describe("PHASE-063 W-232 hijriMonthAsDateRange — the report parameter-bar mapping", () => {
  it("the Hijri month's tabular window becomes the EXISTING dateFrom/dateTo params (the engine's own Gregorian range)", () => {
    // Ramadan 1447 = 2026-02-18 … 2026-03-19 in the shipped table.
    expect(hijriMonthAsDateRange(1447, 9)).toEqual({
      dateFrom: "2026-02-18",
      dateTo: "2026-03-19",
    });
    // Muharram 1448 = 2026-06-17 … 2026-07-16.
    expect(hijriMonthAsDateRange(1448, 1)).toEqual({
      dateFrom: "2026-06-17",
      dateTo: "2026-07-16",
    });
  });

  it("the shipped table's own boundaries refuse typed outside the covered years (the filter's floor)", () => {
    expect(UMM_ALQURA_TABLE_FIRST_AH).toBe(1340);
    expect(UMM_ALQURA_TABLE_LAST_AH).toBe(1500);
    expect(() => hijriMonthAsDateRange(1339, 12)).toThrowError(
      UmmAlQuraOutsideShippedTableError,
    );
    expect(() => hijriMonthAsDateRange(1501, 1)).toThrowError(
      UmmAlQuraOutsideShippedTableError,
    );
  });
});
