/**
 * PHASE-063 (W-233 — T-03, D-11; CR-33 DF-01): THE PRAYER-TIME HINT
 * CHIP — the flag-gated informational surface the wave's two job
 * planes render (the plan's own list: the DEFERRED-POST plane — the
 * POS offline sync queue, the offline sale that posts later — and the
 * BATCH-PRINT plane — the print studio's payslip batch act).
 *
 * THE D-11 LAW (the phase doc's own letter, rendered not narrated):
 * HINTS ONLY — nothing is ever blocked or automated by it. The chip
 * is a passive `role="status"` block with no actions, no callbacks,
 * no effects on its host's behavior; the deferred-post drain and the
 * batch-print act run byte-identically with or without it (the
 * surfaces' specs assert exactly that).
 *
 * THE HONESTY FLOORS (the W-231/W-232 verification discipline):
 *
 * 1. THE COMPUTED TIMES ARE AN APPROXIMATION, DISCLOSED — the chip
 *    renders through the web mirror of the API's pure service (the
 *    Umm al-Qura convention on the published NOAA/USNO solar-position
 *    formulas); the REQUIRES_VERIFICATION chip + the official-source
 *    link travel with every hint (the official announced times are
 *    authoritative).
 *
 * 2. THE TYPED REFUSALS, CAUGHT — a day the geometry cannot deliver
 *    (or a location the convention does not cover) renders the honest
 *    unsupported note + the official source — never a fabricated time.
 *
 * 3. THE CITY IS ALWAYS NAMED — the hint computes for the shipped
 *    reference city the page resolved from the tenant's country
 *    (unknown → the DEFAULT Mecca); the clock times render in the
 *    chip and the city label names them — a reader never mistakes
 *    another city's schedule for their own.
 */
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { formatMessage, localizedName } from "../lib/messages";
import {
  PRAYER_NAMES,
  PRAYER_TIMES_OFFICIAL_SOURCE,
  PrayerTimesInputInvalidError,
  PrayerTimesNotComputableError,
  nextPrayerFrom,
  prayerClock,
  prayerTimesForDate,
  type PrayerKey,
  type PrayerReferenceCity,
} from "../lib/prayer-times";

// -- the client-side snapshot (the chip's own read of "now", city-local) --------------

/** The city-local now — the date + minute-of-day the city's own IANA
 * zone reads at the moment, derived WITHOUT any timezone database
 * beyond the runtime's own Intl (the disclosed baseline: the shipped
 * standard offset is the fallback when the runtime cannot name the
 * zone's offset). */
export interface CityNow {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly nowMinutes: number;
  readonly utcOffsetMinutes: number;
}

/** The offset the city's IANA zone reads at the moment (minutes east
 * of UTC); the shipped STANDARD offset is the fallback (a runtime
 * without longOffset support, or an unknown zone — the disclosed
 * baseline, never a crash). */
export function cityUtcOffsetMinutes(city: PrayerReferenceCity, nowMs: number): number {
  try {
    const formatted = new Intl.DateTimeFormat("en-US", {
      timeZone: city.timeZone,
      timeZoneName: "longOffset",
    }).format(new Date(nowMs));
    const match = /GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(formatted);
    if (match === null) {
      return city.utcOffsetMinutes;
    }
    const sign = match[1] === "-" ? -1 : 1;
    const hours = Number.parseInt(match[2]!, 10);
    const minutes = match[3] === undefined ? 0 : Number.parseInt(match[3], 10);
    return sign * (hours * 60 + minutes);
  } catch {
    return city.utcOffsetMinutes;
  }
}

/** The city's current civil date + minute-of-day + UTC offset. */
export function cityNow(city: PrayerReferenceCity, nowMs: number): CityNow {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: city.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(nowMs));
  const match = /^(\d{4})-(\d{2})-(\d{2}), (\d{2}):(\d{2})$/.exec(parts);
  if (match === null) {
    // The runtime could not read the zone's calendar parts — the
    // honest fallback keeps the chip off (the caller renders the
    // unsupported note rather than a guessed date).
    throw new PrayerTimesInputInvalidError({
      reason: `the runtime could not read the city's calendar parts for ${city.timeZone}`,
    });
  }
  return {
    year: Number.parseInt(match[1]!, 10),
    month: Number.parseInt(match[2]!, 10),
    day: Number.parseInt(match[3]!, 10),
    nowMinutes: Number.parseInt(match[4]!, 10) * 60 + Number.parseInt(match[5]!, 10),
    utcOffsetMinutes: cityUtcOffsetMinutes(city, nowMs),
  };
}

/** The hint snapshot — the city's next prayer at the given moment
 * (the page passes nothing; the chip passes Date.now(); the tests pin
 * fixed moments). Past Isha the next prayer is TOMORROW's Fajr,
 * computed for the city's next calendar day and labeled — never a
 * wrap-around guess. */
export interface PrayerHintSnapshot {
  readonly city: PrayerReferenceCity;
  readonly next: {
    readonly prayer: PrayerKey;
    readonly atMinutes: number;
    readonly tomorrow: boolean;
  } | null;
}

export function prayerHintSnapshot(
  city: PrayerReferenceCity,
  nowMs: number,
): PrayerHintSnapshot {
  const now = cityNow(city, nowMs);
  const today = prayerTimesForDate({
    year: now.year,
    month: now.month,
    day: now.day,
    latitude: city.latitude,
    longitude: city.longitude,
    utcOffsetMinutes: now.utcOffsetMinutes,
  });
  const nextToday = nextPrayerFrom(today, now.nowMinutes);
  if (nextToday !== null) {
    return { city, next: { ...nextToday, tomorrow: false } };
  }
  // Past Isha: the city's NEXT calendar day's Fajr (the +24h read of
  // the same zone — the offset re-derived so a DST boundary inside
  // the 24h window is honored).
  const nextDay = cityNow(city, nowMs + 24 * 60 * 60 * 1000);
  const tomorrow = prayerTimesForDate({
    year: nextDay.year,
    month: nextDay.month,
    day: nextDay.day,
    latitude: city.latitude,
    longitude: city.longitude,
    utcOffsetMinutes: nextDay.utcOffsetMinutes,
  });
  return { city, next: { prayer: "FAJR", atMinutes: tomorrow.times.FAJR, tomorrow: true } };
}

// -- the render ------------------------------------------------------------------------

/** The REQUIRES_VERIFICATION chip (the same render class as the
 * dual-date edge marker — the disclosed approximation is never
 * mistaken for the official announcement). */
function VerificationChip({ locale, title }: { locale: Locale; title: string }): JSX.Element {
  const d = getDictionary(locale);
  return (
    <span
      title={title}
      className="inline-flex w-fit items-center rounded-sm border border-warning-border bg-warning-bg px-1.5 py-0.5 text-xs leading-4 text-warning-text"
    >
      {d.hijriDateChip}
    </span>
  );
}

/**
 * The prayer-time hint chip. Pure presentational over the snapshot
 * (no hooks, the Card/notices precedent): an informational
 * `role="status"` block — no actions, no effects on the host plane
 * (D-11: hints only, never blocking). The typed refusals are CAUGHT
 * here and rendered as the honest unsupported note + the official
 * source, never a fabricated time.
 */
export function PrayerHintChip({
  locale,
  city,
  nowMs,
}: {
  locale: Locale;
  city: PrayerReferenceCity;
  /** The moment the snapshot reads (defaults to the render's own
   * clock; the tests pin fixed moments). */
  nowMs?: number;
}): JSX.Element {
  const d = getDictionary(locale);
  const cityName = localizedName(city.cityEn, city.cityAr, locale);

  let snapshot: PrayerHintSnapshot;
  try {
    snapshot = prayerHintSnapshot(city, nowMs ?? Date.now());
  } catch (error) {
    if (error instanceof PrayerTimesNotComputableError || error instanceof PrayerTimesInputInvalidError) {
      return (
        <div
          data-testid="prayer-hint-chip"
          data-hint-state="unsupported"
          role="status"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-600"
        >
          <span>{d.prayerHintUnsupported}</span>
          <a
            href={PRAYER_TIMES_OFFICIAL_SOURCE.url}
            target="_blank"
            rel="noreferrer"
            className="text-xs underline"
            title={PRAYER_TIMES_OFFICIAL_SOURCE.noteEn}
          >
            {d.hijriDateOfficialSource}
          </a>
        </div>
      );
    }
    throw error;
  }

  if (snapshot.next === null) {
    // Unreachable by construction (the snapshot resolves tomorrow's
    // Fajr past Isha) — the honest floor still renders the unsupported
    // note rather than an empty chip.
    return (
      <div
        data-testid="prayer-hint-chip"
        data-hint-state="empty"
        role="status"
        className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-600"
      >
        <span>{d.prayerHintUnsupported}</span>
      </div>
    );
  }

  const name = PRAYER_NAMES.find((entry) => entry.key === snapshot.next!.prayer)!;
  const prayerName = locale === "ar" ? name.nameAr : name.nameEn;

  return (
    <div
      data-testid="prayer-hint-chip"
      data-hint-state="ok"
      role="status"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-600"
    >
      <span className="font-medium text-gray-800">{d.prayerHintNextLabel}:</span>
      <span dir="auto" title={d.prayerHintMethodNote}>
        {prayerName}
      </span>
      <span dir="ltr" className="font-mono tabular-nums" title={d.prayerHintMethodNote}>
        {prayerClock(snapshot.next.atMinutes)}
      </span>
      {snapshot.next.tomorrow ? <span>({d.prayerHintTomorrow})</span> : null}
      <span aria-hidden="true">·</span>
      <span>{formatMessage(d.prayerHintCityTimes, { city: cityName })}</span>
      <span aria-hidden="true">·</span>
      <span>{d.prayerHintOnlyNote}</span>
      <VerificationChip locale={locale} title={d.prayerHintVerifyTitle} />
      <a
        href={PRAYER_TIMES_OFFICIAL_SOURCE.url}
        target="_blank"
        rel="noreferrer"
        className="text-xs underline"
        title={PRAYER_TIMES_OFFICIAL_SOURCE.noteEn}
      >
        {d.hijriDateOfficialSource}
      </a>
    </div>
  );
}
