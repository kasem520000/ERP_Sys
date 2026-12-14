"use client";

/**
 * PHASE-062 (W-222 — T-14, CR-32; OA-01): the numerals preference
 * picker — the per-user flag's STORAGE surface (user_ui_preferences.
 * numerals through the /api/v1/ux/preferences self-plane; the
 * phase doc's own boundary: the preference is STORED here, the
 * RENDERING completes in PHASE-063 — the note surfaces the
 * boundary honestly, never a fake immediate effect).
 *
 * THE LAWS:
 * 1. THE SELF-PLANE: no permission key (SESSION_ROUTES — the
 *    least-privilege floor; the theme toggle's own family).
 * 2. THE PERSISTENCE: the server row is the source (the
 *    cross-device sync; the saved feedback + the typed refusal —
 *    the profile-form family's own shapes).
 * 3. THE ACCESSIBLE FLOOR: the segmented group carries the role +
 *    the label; the touch-target law (the theme toggle's own).
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { bffFetch } from "../lib/client-api";

export type NumeralsPreference = "western" | "arabic-indic";

export function NumeralsPicker({
  initial,
  labels,
}: {
  readonly initial: NumeralsPreference;
  readonly labels: {
    readonly title: string;
    readonly western: string;
    readonly arabicIndic: string;
    readonly saved: string;
    readonly renderNote: string;
    readonly groupLabel: string;
  };
}): JSX.Element {
  const [pref, setPref] = useState<NumeralsPreference>(initial);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = useCallback(
    (next: NumeralsPreference) => {
      setPref(next);
      setSaved(false);
      setError(null);
      setBusy(true);
      void bffFetch("ux/preferences", { method: "PUT", body: { numerals: next } })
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

  const options: ReadonlyArray<{ value: NumeralsPreference; label: string }> = [
    { value: "western", label: labels.western },
    { value: "arabic-indic", label: labels.arabicIndic },
  ];

  return (
    <section
      aria-labelledby="numerals-title"
      data-testid="numerals-picker"
      className="flex flex-col gap-2"
    >
      <h3 id="numerals-title" className="text-sm font-semibold text-gray-900">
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
