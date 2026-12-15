"use client";

/**
 * PHASE-063 (W-232 — T-02, D-02; CR-33 DF-01): the calendar preference
 * picker — the per-user user_ui_preferences.calendar STORAGE surface
 * (the self-plane, the numerals picker's own family: 'gregorian' |
 * 'hijri' | 'dual', the column's DEFAULT 'dual' — existing users see
 * the second Hijri line immediately, the phase's own letter). THE
 * LAWS (the numerals picker's own, verbatim):
 *
 * 1. THE SELF-PLANE: no permission key (SESSION_ROUTES — the
 *    least-privilege floor; the theme toggle's own family).
 * 2. THE PERSISTENCE: the server row is the source (the cross-device
 *    sync; the saved feedback + the typed refusal shapes).
 * 3. THE ACCESSIBLE FLOOR: the segmented group carries the role +
 *    the label; the touch-target law.
 *
 * THE RENDER NOTE (the honest boundary): this picker stores the
 * preference; the RENDERING is live in this same wave (the DualDate
 * seam) — the note surfaces the D-02 boundary (display only, the
 * fiscal periods stay Gregorian).
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { bffFetch } from "../lib/client-api";
import type { CalendarPreference } from "../lib/hijri-calendar";

export function CalendarPicker({
  initial,
  labels,
}: {
  readonly initial: CalendarPreference;
  readonly labels: {
    readonly title: string;
    readonly gregorian: string;
    readonly hijri: string;
    readonly dual: string;
    readonly saved: string;
    readonly renderNote: string;
    readonly groupLabel: string;
  };
}): JSX.Element {
  const [pref, setPref] = useState<CalendarPreference>(initial);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = useCallback(
    (next: CalendarPreference) => {
      setPref(next);
      setSaved(false);
      setError(null);
      setBusy(true);
      void bffFetch("ux/preferences", { method: "PUT", body: { calendar: next } })
        .then((result) => {
          if (result.ok) {
            setSaved(true);
          } else {
            setError(`${result.status}`);
          }
        })
        .catch(() => setError("network"))
        .finally(() => setBusy(false));
    },
    [],
  );

  const options: ReadonlyArray<{ value: CalendarPreference; label: string }> = [
    { value: "gregorian", label: labels.gregorian },
    { value: "hijri", label: labels.hijri },
    { value: "dual", label: labels.dual },
  ];

  return (
    <section
      aria-labelledby="calendar-title"
      data-testid="calendar-picker"
      className="flex flex-col gap-2"
    >
      <h3 id="calendar-title" className="text-sm font-semibold text-gray-900">
        {labels.title}
      </h3>
      <div
        role="group"
        aria-label={labels.groupLabel}
        className="inline-flex w-fit items-center overflow-hidden rounded-md border border-default bg-surface-card"
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            disabled={busy}
            onClick={() => choose(option.value)}
            aria-pressed={pref === option.value}
            data-calendar-option={option.value}
            className="min-h-[var(--erp-density-touch-target)] px-3 py-1 text-xs outline-none hover:bg-surface-sunken aria-pressed:bg-primary-600 aria-pressed:text-white disabled:opacity-60"
          >
            <span>{option.label}</span>
          </button>
        ))}
      </div>
      {saved ? (
        <p role="status" className="text-xs text-gray-600">
          {labels.saved}
        </p>
      ) : null}
      {error !== null ? (
        <p role="alert" className="text-xs text-danger-700">
          {error}
        </p>
      ) : null}
      <p className="text-xs text-gray-500">{labels.renderNote}</p>
    </section>
  );
}
