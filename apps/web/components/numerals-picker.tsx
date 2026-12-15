"use client";

/**
 * PHASE-062 (W-222 — T-14, CR-32; OA-01) — the numerals preference
 * picker — the per-user flag's STORAGE surface (user_ui_preferences.
 * numerals through the /api/v1/ux/preferences self-plane).
 * PHASE-063 (W-243 — T-13, OA-01): THE COMPLETION — the stored flag
 * now RENDERS: the note is the live rendering note (the 062
 * boundary note honestly retired — the storage surface and the
 * rendering plane the SAME preference), plus the two standing
 * laws the plan's own letter mandates on this surface: the
 * digit-shape law (Arabic-Indic ٠١٢٣٤٥٦٧٨٩ never the Eastern
 * ۰۱۲۳۴۵۶۷۸۹ — verified per shipped font) and the exports' ASCII
 * law (machine-readable export fields never localize digits).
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
import type { NumeralsPreference } from "../lib/numerals";

/** The preference type's own single source: the pure formatter
 * module (the W-243 mirror law — the picker's storage shape and
 * the rendering plane's shape are ONE type, never two). */
export type { NumeralsPreference };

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
    /** PHASE-063 (W-243): the digit-shape law's disclosure (the
     * Arabic-Indic shape shipped — the Eastern shape never emitted;
     * the per-font verification). */
    readonly shapeNote: string;
    /** PHASE-063 (W-243): the exports' ASCII law's disclosure
     * (machine-readable export fields never localize digits). */
    readonly exportNote: string;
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
      {/* PHASE-063 (W-243 — T-13): the two standing laws the
       * plan's own letter mandates beside the preference (D-10):
       * the digit-shape law + the exports' ASCII law. */}
      <ul className="flex flex-col gap-1 text-xs text-gray-500">
        <li>{labels.shapeNote}</li>
        <li>{labels.exportNote}</li>
      </ul>
    </section>
  );
}
