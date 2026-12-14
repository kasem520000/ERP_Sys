"use client";

/**
 * PHASE-062 (W-224 — T-18, D-15): THE SHARED TABLE↔CALENDAR TOGGLE (R-12
 * — the v3.2 trio's first arm): one calendar component every
 * date-bearing worklist renders beside its own DataTable — the month
 * grid and the week strip, AR/EN (the dictionary's own day labels —
 * the distDay* axis reused, never duplicated; the page's own direction
 * carries the grid — no second direction law), navigation
 * (prev/next/today), the day-count fold at 3 events + the +N
 * disclosure, the drill links through the surface's own href law, and
 * THE RANGE LAW (a leave request covers its full span — the caller's
 * datesOf surfaces every covered ISO date; a single-dated row covers
 * one).
 *
 * THE HIJRI BOUNDARY (honest, disclosed): the grid renders the
 * GREGORIAN calendar now; the Hijri secondary labels ride PHASE-063
 * (the numerals/Hijri wave's own clock) — never a fabricated
 * conversion here.
 *
 * Pure presentational: the rows arrive from the caller (the register
 * stays the source); no fetch, no posting — a view, never an engine.
 */
import { useMemo, useState, type JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { cx } from "../lib/cx";

/** A calendar event: the row's main + optional secondary line + its
 * drill href (the surface's own link law) + an optional tone chip. */
export interface CalendarEvent {
  readonly main: string;
  readonly secondary?: string;
  readonly href?: string;
  readonly tone?: "danger" | "warning" | "primary";
}

/** The day-names axis: Sunday-first in BOTH locales (the Arabic
 * convention; deterministic — never a locale-dependent week start).
 * The dictionary's own dist* labels (the distribution day codes'
 * axis — reused, never duplicated). */
const DAY_KEYS = [
  "distDaySun",
  "distDayMon",
  "distDayTue",
  "distDayWed",
  "distDayThu",
  "distDayFri",
  "distDaySat",
] as const;

/** The month-name axis (this wave's own keys — no prior month-label
 * axis exists in the dictionaries). */
const MONTH_KEYS = [
  "calendarMonthJan",
  "calendarMonthFeb",
  "calendarMonthMar",
  "calendarMonthApr",
  "calendarMonthMay",
  "calendarMonthJun",
  "calendarMonthJul",
  "calendarMonthAug",
  "calendarMonthSep",
  "calendarMonthOct",
  "calendarMonthNov",
  "calendarMonthDec",
] as const;

/** Integral month shift on a year-month pair (pure integer
 * arithmetic — never a floating-point rounding, ADR-0009's own
 * spirit; year × 12 keeps the domain non-negative). */
function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const zero = year * 12 + (month - 1) + delta;
  return { year: (zero - (zero % 12)) / 12, month: (zero % 12) + 1 };
}

/** ISO date parts (UTC math — no locale, no timezone drift). */
function isoParts(iso: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return null;
  }
  const [year, month, day] = iso.split("-").map(Number);
  return { year: year!, month: month!, day: day! };
}

/** The ISO span between two dates (inclusive — the range law's own
 * floor: a leave 2026-01-30 → 2026-02-02 covers four dates). */
export function isoSpan(start: string, end: string): readonly string[] {
  const from = isoParts(start);
  const to = isoParts(end);
  if (from === null || to === null) {
    return [];
  }
  const out: string[] = [];
  let ms = Date.UTC(from.year, from.month - 1, from.day);
  const last = Date.UTC(to.year, to.month - 1, to.day);
  while (ms <= last && out.length < 400) {
    out.push(new Date(ms).toISOString().slice(0, 10));
    ms += 86_400_000;
  }
  return out;
}

export function WorklistCalendar<T>({
  locale,
  rows,
  datesOf,
  eventOf,
}: {
  locale: Locale;
  /** The worklist's own rows (the register stays the source). */
  rows: readonly T[];
  /** Every ISO date the row covers (a single-dated row → one date; a
   * leave span → its every covered date — the range law). */
  datesOf: (row: T) => readonly string[];
  /** The row's calendar event (the main/secondary lines + the drill). */
  eventOf: (row: T) => CalendarEvent;
}): JSX.Element {
  const d = getDictionary(locale);
  const today = new Date().toISOString().slice(0, 10);
  const [mode, setMode] = useState<"month" | "week">("month");
  const [cursor, setCursor] = useState(() => {
    const parts = isoParts(today);
    return parts === null ? { year: 2026, month: 1 } : { year: parts.year, month: parts.month };
  });

  // The date → events index (the caller's own rows, every covered date).
  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const row of rows) {
      for (const date of datesOf(row)) {
        const list = map.get(date) ?? [];
        list.push(eventOf(row));
        map.set(date, list);
      }
    }
    return map;
  }, [rows, datesOf, eventOf]);

  const dayLabels = DAY_KEYS.map((key) => d[key]);

  /** The month grid: a 6×7 ISO-date lattice (the leading/trailing days
   * of the neighbouring months render dimmed — the calendar's own law). */
  const monthCells = useMemo(() => {
    const startOffset = new Date(Date.UTC(cursor.year, cursor.month - 1, 1)).getUTCDay();
    const startMs = Date.UTC(cursor.year, cursor.month - 1, 1) - startOffset * 86_400_000;
    const cells: { iso: string; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i += 1) {
      const cell = new Date(startMs + i * 86_400_000);
      cells.push({
        iso: cell.toISOString().slice(0, 10),
        inMonth: cell.getUTCMonth() === cursor.month - 1,
      });
    }
    return cells;
  }, [cursor]);

  /** The week strip: the 7 days of the current week (Sunday-first —
   * the operator's own window; the prev/next walk by week). */
  const weekCells = useMemo(() => {
    const anchor = new Date(`${today}T00:00:00Z`);
    const startMs = anchor.getTime() - anchor.getUTCDay() * 86_400_000;
    const cells: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      cells.push(new Date(startMs + i * 86_400_000).toISOString().slice(0, 10));
    }
    return cells;
  }, [today]);

  const monthTitle = d[MONTH_KEYS[cursor.month - 1]!];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold" aria-live="polite">
          {monthTitle} {cursor.year}
        </span>
        <span className="flex gap-1">
          <ButtonSmall
            label={d.calendarPrev}
            onClick={() => setCursor(shiftMonth(cursor.year, cursor.month, mode === "month" ? -1 : -4))}
          />
          <ButtonSmall
            label={d.calendarToday}
            onClick={() => {
              const parts = isoParts(today);
              if (parts !== null) {
                setCursor({ year: parts.year, month: parts.month });
              }
            }}
          />
          <ButtonSmall
            label={d.calendarNext}
            onClick={() => setCursor(shiftMonth(cursor.year, cursor.month, mode === "month" ? 1 : 4))}
          />
        </span>
        <span className="flex gap-1">
          <ButtonSmall label={d.calendarModeMonth} onClick={() => setMode("month")} active={mode === "month"} />
          <ButtonSmall label={d.calendarModeWeek} onClick={() => setMode("week")} active={mode === "week"} />
        </span>
      </div>

      {mode === "month" ? (
        <div
          className="grid grid-cols-7 gap-px overflow-hidden rounded-md border border-subtle bg-subtle text-center"
          role="grid"
          aria-label={d.calendarViewLabel}
        >
          {dayLabels.map((label) => (
            <div key={label} className="bg-surface-muted p-1.5 text-xs font-medium text-gray-600">
              {label}
            </div>
          ))}
          {monthCells.map((cell) => {
            const events = byDate.get(cell.iso) ?? [];
            const isToday = cell.iso === today;
            return (
              <div
                key={cell.iso}
                className={cnCell(cell.inMonth)}
                aria-current={isToday ? "date" : undefined}
              >
                <div
                  className={cx(
                    "mx-auto flex h-6 w-6 items-center justify-center rounded-full text-xs",
                    isToday ? "bg-primary-600 font-semibold text-white" : "text-gray-700",
                  )}
                >
                  {Number(cell.iso.slice(8, 10))}
                </div>
                <ul className="mt-1 space-y-0.5">
                  {events.slice(0, 3).map((event, index) => (
                    <li key={index}>{renderEvent(event)}</li>
                  ))}
                  {events.length > 3 && (
                    <li className="px-1 text-xs text-gray-500">{`+${events.length - 3}`}</li>
                  )}
                </ul>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-7" role="grid" aria-label={d.calendarViewLabel}>
          {weekCells.map((iso) => {
            const events = byDate.get(iso) ?? [];
            const isToday = iso === today;
            return (
              <div
                key={iso}
                className={cx("rounded-md border p-2", isToday ? "border-primary-600" : "border-subtle")}
                aria-current={isToday ? "date" : undefined}
              >
                <div className="mb-1 text-xs font-medium text-gray-600">
                  {dayLabels[new Date(`${iso}T00:00:00Z`).getUTCDay()]} · {Number(iso.slice(8, 10))}
                </div>
                {events.length === 0 ? (
                  <p className="text-xs text-gray-400">{d.calendarEmptyDay}</p>
                ) : (
                  <ul className="space-y-1">
                    {events.map((event, index) => (
                      <li key={index}>{renderEvent(event)}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  /** One event chip (the month cell's compact + the week cell's full
   * posture — the same renderer, the shared tone law). */
  function renderEvent(event: CalendarEvent): JSX.Element {
    const tone =
      event.tone === "danger"
        ? "bg-danger-bg text-danger-text"
        : event.tone === "warning"
          ? "bg-warning-bg text-warning-text"
          : "bg-primary-100 text-primary-800";
    if (event.href !== undefined) {
      return (
        <a href={event.href} className={`block truncate rounded px-1 text-xs leading-4 ${tone}`} title={event.main}>
          {event.main}
        </a>
      );
    }
    return (
      <span className={`block truncate rounded px-1 text-xs leading-4 ${tone}`} title={event.main}>
        {event.main}
      </span>
    );
  }
}

function cnCell(inMonth: boolean): string {
  return cx("min-h-16 bg-surface-card p-1", !inMonth && "opacity-40");
}

/** THE TABLE↔CALENDAR TOGGLE (the shared pair every date-bearing
 * worklist renders beside its own register — the same two buttons,
 * the same mode law, across the four surfaces). */
export function WorklistViewToggle({
  mode,
  onModeChange,
  labels,
}: {
  mode: "table" | "calendar";
  onModeChange: (mode: "table" | "calendar") => void;
  labels: { readonly table: string; readonly calendar: string };
}): JSX.Element {
  return (
    <span className="inline-flex overflow-hidden rounded-sm border border-subtle" role="group">
      <button
        type="button"
        aria-pressed={mode === "table"}
        onClick={() => onModeChange("table")}
        className={cx(
          "px-2.5 py-1 text-xs transition-colors",
          mode === "table" ? "bg-primary-600 text-white" : "bg-surface-card text-gray-700 hover:bg-surface-muted",
        )}
      >
        {labels.table}
      </button>
      <button
        type="button"
        aria-pressed={mode === "calendar"}
        onClick={() => onModeChange("calendar")}
        className={cx(
          "px-2.5 py-1 text-xs transition-colors",
          mode === "calendar" ? "bg-primary-600 text-white" : "bg-surface-card text-gray-700 hover:bg-surface-muted",
        )}
      >
        {labels.calendar}
      </button>
    </span>
  );
}

/** The small navigation button (the calendar's own compact posture). */
function ButtonSmall({ label, onClick, active }: { label: string; onClick: () => void; active?: boolean }): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "rounded-sm border px-2 py-0.5 text-xs transition-colors",
        active
          ? "border-primary-600 bg-primary-600 text-white"
          : "border-subtle bg-surface-card text-gray-700 hover:bg-surface-muted",
      )}
    >
      {label}
    </button>
  );
}
