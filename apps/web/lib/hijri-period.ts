/**
 * PHASE-063 (W-232 — T-02, D-02/D-03; CR-33 DF-01): THE HIJRI
 * PERIOD-FILTER HELPERS — the pure mapping the Hijri-aware period
 * filters and the PP-09 closing labels render through. THE D-02
 * BOUNDARY (the phase doc's own out-of-scope law): a Hijri month
 * window is mapped ONTO THE EXISTING GREGORIAN FISCAL PERIODS — this
 * helper NEVER creates, mutates, or re-derives a period (never a
 * second fiscal engine; the fiscal machinery stays Gregorian,
 * untouched); it only labels and selects.
 *
 * THE HONESTY FLOORS (carried from the W-231 service through the
 * W-232 client mirror, lib/hijri-calendar.ts):
 *
 * 1. THE SHIPPED TABLE IS THE ONLY AUTHORITY — the labels derive from
 *    the mirror's toHijri over the shipped tabular data (1340–1500 AH
 *    = 1921-09-04 … 2077-11-16 CE); a window outside the shipped
 *    range returns null (the caller renders the period WITHOUT a
 *    Hijri label — never a fabricated conversion, never a crash).
 *
 * 2. THE TABULAR APPROXIMATION DISCLOSURE — every label is the
 *    arithmetic (tabular) construction's output, which can diverge
 *    from the official moon-sighting announcements near month
 *    boundaries (D-03): the surfaces carry the disclosure note, and
 *    `boundaryTouched` tells them when a window endpoint lands
 *    exactly on a month-boundary day (the REQUIRES_VERIFICATION
 *    class the marker discipline covers).
 *
 * 3. THE OVERLAP MAPPING — a fiscal period overlaps a Hijri month
 *    window iff period.startDate <= window.endIso AND
 *    period.endDate >= window.startIso (ISO `YYYY-MM-DD` compares
 *    lexicographically = chronologically); the EXISTING periods are
 *    only ever FILTERED, never re-derived.
 */
import { hijriMonthBounds, toHijri } from "./hijri-calendar";
import type { Locale } from "../i18n/dictionaries";

/** A Hijri window's display label + its own honesty facts. */
export interface HijriWindowLabel {
  /** The canonical label, e.g. "رمضان 1447هـ" or "شعبان – رمضان 1447هـ". */
  readonly label: string;
  /** The count of Hijri months the window spans (≥ 1). */
  readonly monthsSpanned: number;
  /** True when a window endpoint lands on a Hijri month-boundary day
   * (the 1st or the last of a month) — the REQUIRES_VERIFICATION
   * divergence class (the marker discipline's own surface). */
  readonly boundaryTouched: boolean;
}

function monthRef(ah: number, month: number, locale: Locale): string {
  const names = hijriMonthBounds(ah, month);
  return locale === "ar"
    ? `${names.monthNameAr} ${ah}هـ`
    : `${names.monthNameEn} ${ah} AH`;
}

/**
 * THE HIJRI LABEL OF A GREGORIAN WINDOW — the months the window
 * spans, in the active locale's canonical form. Returns null when
 * either endpoint falls outside the shipped tabular range (the honest
 * refusal — the caller renders the period's own name only).
 */
export function hijriWindowLabelOf(
  startIso: string,
  endIso: string,
  locale: Locale,
): HijriWindowLabel | null {
  let start: ReturnType<typeof toHijri>;
  let end: ReturnType<typeof toHijri>;
  try {
    start = toHijri(startIso);
    end = toHijri(endIso);
  } catch {
    // The typed range refusal (or an invalid input) — never a
    // fabricated label: the caller renders without the Hijri line.
    return null;
  }
  if (end.hijri.ah < start.hijri.ah || (end.hijri.ah === start.hijri.ah && end.hijri.month < start.hijri.month)) {
    // A window outside the calendar's own order is not labelable —
    // the honest null (the caller's own validation governs).
    return null;
  }
  const monthsSpanned =
    (end.hijri.ah - start.hijri.ah) * 12 + (end.hijri.month - start.hijri.month) + 1;
  let label: string;
  if (monthsSpanned === 1) {
    label = monthRef(start.hijri.ah, start.hijri.month, locale);
  } else if (start.hijri.ah === end.hijri.ah) {
    const first = hijriMonthBounds(start.hijri.ah, start.hijri.month);
    const last = hijriMonthBounds(end.hijri.ah, end.hijri.month);
    label =
      locale === "ar"
        ? `${first.monthNameAr} – ${last.monthNameAr} ${start.hijri.ah}هـ`
        : `${first.monthNameEn}–${last.monthNameEn} ${start.hijri.ah} AH`;
  } else {
    label = `${monthRef(start.hijri.ah, start.hijri.month, locale)} – ${monthRef(end.hijri.ah, end.hijri.month, locale)}`;
  }
  return {
    label,
    monthsSpanned,
    boundaryTouched: start.edgeMarker !== null || end.edgeMarker !== null,
  };
}

/** The minimal structural shape the overlap mapping needs — the
 * EXISTING fiscal period rows satisfy it structurally (no coupling,
 * never a re-derivation of the period's own fields). */
export interface FiscalPeriodLike {
  readonly id: string;
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
}

/**
 * THE HIJRI MONTH WINDOW MAPPED ONTO THE EXISTING GREGORIAN FISCAL
 * PERIODS — the periods whose own [startDate, endDate] windows
 * OVERLAP the Hijri month's tabular window (the overlap law:
 * period.startDate <= window.endIso AND period.endDate >=
 * window.startIso). Outside the shipped table: the typed refusal
 * propagates (the caller catches and renders the honest range —
 * never a guessed window). THE EXISTING PERIODS ARE ONLY FILTERED
 * (D-02: never a second engine — nothing is created, mutated, or
 * re-derived).
 */
export function fiscalPeriodsOverlappingHijriMonth<P extends FiscalPeriodLike>(
  ah: number,
  month: number,
  periods: readonly P[],
): readonly P[] {
  const window = hijriMonthBounds(ah, month);
  return periods.filter(
    (period) => period.startDate <= window.endIso && period.endDate >= window.startIso,
  );
}

/**
 * The report parameter-bar mapping — the Hijri month's tabular
 * window as the existing dateFrom/dateTo range the report engine
 * already consumes (the engine's own Gregorian params, unchanged).
 * Outside the shipped table: the typed refusal propagates.
 */
export function hijriMonthAsDateRange(ah: number, month: number): { dateFrom: string; dateTo: string } {
  const window = hijriMonthBounds(ah, month);
  return { dateFrom: window.startIso, dateTo: window.endIso };
}
