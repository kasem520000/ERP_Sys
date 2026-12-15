/**
 * PHASE-063 (W-232 — T-02, D-02/D-03; CR-33 DF-01): THE DUAL-CALENDAR
 * DATE RENDERER — the shared date-display seam the web surfaces render
 * through. Pure presentational (no hooks, the Card/notices precedent —
 * safe in server pages and client components alike): a date renders
 * per the per-user calendar preference (user_ui_preferences.calendar,
 * the W-230 column — 'gregorian' the current form verbatim · 'hijri'
 * the Hijri label primary · 'dual' both lines, D-02's own DEFAULT).
 *
 * THE HONESTY FLOORS (the phase doc's own laws, rendered — never
 * narrated):
 *
 * 1. THE REQUIRES_VERIFICATION EDGE MARKER — wherever a Hijri date
 *    renders and the conversion carries the month-boundary marker, the
 *    chip + the OFFICIAL Umm al-Qura source link render with it (the
 *    tabular approximation diverges from official moon-sighting
 *    announcements near month boundaries — the marker surfaces before
 *    any fiscal action could rely on an unmarked edge date).
 *
 * 2. THE TYPED RANGE REFUSAL, CAUGHT — a date outside the shipped
 *    tabular range (or a malformed value) is NEVER fabricated: the
 *    honest refusal note renders the shipped range
 *    (1921-09-04 … 2077-11-16) + the official-source pointer, exactly
 *    what the typed UMM_ALQURA_OUTSIDE_SHIPPED_TABLE error carries.
 *
 * 3. THE GREGORIAN FISCAL FLOOR — the Hijri line is a DISPLAY layer
 *    only: the Gregorian date stays the record's own string (the
 *    fiscal periods stay Gregorian — never a second engine, D-02).
 */
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import {
  UMM_ALQURA_OFFICIAL_SOURCE,
  UmmAlQuraOutsideShippedTableError,
  calendarPreferenceOf,
  gregorianDateOf,
  hijriDateLabel,
  toHijri,
  type CalendarPreference,
} from "../lib/hijri-calendar";
import { formatDateTime } from "../lib/messages";

/** The official-source link's honest shape — the URL the marker/refusal
 * payloads carry, opened in a new tab (the portal domain is flagged
 * BASELINE_DOMAIN_REQUIRES_VERIFICATION per the official-sources
 * register discipline; the label says exactly that). */
function OfficialSourceLink({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  return (
    <a
      href={UMM_ALQURA_OFFICIAL_SOURCE.url}
      target="_blank"
      rel="noreferrer"
      className="text-xs underline"
      title={UMM_ALQURA_OFFICIAL_SOURCE.noteEn}
    >
      {d.hijriDateOfficialSource}
    </a>
  );
}

/** The REQUIRES_VERIFICATION chip (the edge marker's render). */
function VerificationChip({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  return (
    <span
      data-testid="hijri-edge-marker"
      title={d.hijriDateChipTitle}
      className="ms-1 inline-flex w-fit items-center rounded-sm border border-warning-border bg-warning-bg px-1.5 py-0.5 text-xs leading-4 text-warning-text"
    >
      {d.hijriDateChip}
    </span>
  );
}

/** The typed-refusal catch: the shipped range + the official source —
 * never a fabricated conversion (the typed error's own payload,
 * rendered). */
function RefusalNote({
  locale,
  range,
}: {
  locale: Locale;
  range: { firstGregorian: string; lastGregorian: string; firstHijri: string; lastHijri: string };
}): JSX.Element {
  const d = getDictionary(locale);
  return (
    <span
      data-testid="hijri-refusal-note"
      className="ms-1 inline-flex flex-wrap items-center gap-1 text-xs text-gray-500"
    >
      <span>{d.hijriDateOutsideRange}</span>
      <span className="font-mono" dir="ltr">
        {`${range.firstGregorian} … ${range.lastGregorian}`}
      </span>
      <span className="font-mono" dir="ltr">
        {`${range.firstHijri} … ${range.lastHijri} AH`}
      </span>
      <OfficialSourceLink locale={locale} />
    </span>
  );
}

/** The Hijri line: the canonical label + the edge marker chip + the
 * official-source link whenever the marker is present. */
function HijriLine({
  locale,
  iso,
  marker,
}: {
  locale: Locale;
  iso: string;
  marker: boolean;
}): JSX.Element {
  return (
    <span className="inline-flex flex-wrap items-center" data-testid="hijri-date-line">
      <span className="font-mono" dir="ltr" title={iso}>
        {iso}
      </span>
      {marker ? (
        <>
          <VerificationChip locale={locale} />
          <OfficialSourceLink locale={locale} />
        </>
      ) : null}
    </span>
  );
}

/**
 * The dual-calendar date renderer. `iso` is the record's own date or
 * datetime string (rendered VERBATIM on the Gregorian side — the house
 * formatDateTime for datetimes, the raw ISO for date-only values);
 * `calendar` is the page-resolved preference (the flag-gated
 * effectiveCalendarPreference resolution rides the pages).
 */
export function DualDate({
  iso,
  calendar,
  locale,
  datetime = false,
}: {
  /** The record's own date/datetime string (null/empty renders the
   * honest dash — never a fabricated date). */
  iso: string | null | undefined;
  /** The per-user calendar preference (default 'dual' — the column's
   * own DEFAULT, D-02). */
  calendar?: CalendarPreference;
  locale: Locale;
  /** True renders the Gregorian side as the medium date+time form
   * (formatDateTime); false renders the date's own ISO form. */
  datetime?: boolean;
}): JSX.Element {
  const preference: CalendarPreference = calendarPreferenceOf(calendar);
  const day = gregorianDateOf(iso);
  if (day === null) {
    return <span className="text-xs text-gray-500">—</span>;
  }

  // The Gregorian line — the record's own string, the current form.
  const gregorian = datetime ? gregorianDateTimeOf(iso ?? day, locale) : day;

  if (preference === "gregorian") {
    return (
      <span className="font-mono tabular-nums" dir="ltr">
        {gregorian}
      </span>
    );
  }

  let conversion: ReturnType<typeof toHijri> | null = null;
  // The shipped range's own constant form (the fallback note's honest
  // floor — the typed error's own details override it below).
  let refusalRange: Parameters<typeof RefusalNote>[0]["range"] = {
    firstHijri: "1340-01-01",
    lastHijri: "1500-12-29",
    firstGregorian: "1921-09-04",
    lastGregorian: "2077-11-16",
  };
  try {
    conversion = toHijri(day);
  } catch (error) {
    // The typed refusals — caught here and rendered honestly below: the
    // outside-range refusal carries the shipped range + the official
    // source pointer in its own details (a malformed value falls to the
    // constant shipped range — never a fabricated conversion either way).
    if (error instanceof UmmAlQuraOutsideShippedTableError) {
      const details = error.details as { shippedRange?: Parameters<typeof RefusalNote>[0]["range"] };
      if (details.shippedRange !== undefined) {
        refusalRange = details.shippedRange;
      }
    }
  }

  if (conversion === null) {
    return (
      <span className="inline-flex flex-wrap items-baseline gap-1">
        <span className="font-mono tabular-nums" dir="ltr">
          {gregorian}
        </span>
        <RefusalNote locale={locale} range={refusalRange} />
      </span>
    );
  }

  const hijri = hijriDateLabel(conversion, locale);
  if (preference === "hijri") {
    // The Hijri primary line — the Gregorian stays one title away (the
    // record's own string is never lost).
    return (
      <span className="inline-flex flex-wrap items-baseline gap-1" data-testid="dual-date">
        <HijriLine
          locale={locale}
          iso={hijri}
          marker={conversion.edgeMarker !== null}
        />
        <span className="sr-only">{gregorian}</span>
      </span>
    );
  }

  // 'dual' — the Gregorian line + the Hijri companion line.
  return (
    <span className="inline-flex flex-col gap-0" data-testid="dual-date">
      <span className="font-mono tabular-nums" dir="ltr">
        {gregorian}
      </span>
      <HijriLine locale={locale} iso={hijri} marker={conversion.edgeMarker !== null} />
    </span>
  );
}

/** The Gregorian datetime side — the house formatDateTime (medium
 * date+time in the page locale; the record's own string when it does
 * not parse — the shared helper, no local reimplementation). */
function gregorianDateTimeOf(iso: string, locale: Locale): string {
  return formatDateTime(iso, locale);
}
