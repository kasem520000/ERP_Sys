"use client";

/**
 * PHASE-062 (W-220 — T-12, D-11; PP-29 — the last-updated indicators on
 * every screen): THE SHARED DATA-FRESHNESS SURFACE — one hook, one
 * stamp, the same shape every data-bearing surface adopts:
 *
 * - `useLastUpdated()` returns the stamp-write seam: call `stamp()`
 *   after EVERY successful fetch (the data-fetched-at moment — the
 *   SWR-ish reval law already in the boards, made uniform here);
 * - `<LastUpdatedStamp at={...} label={...} />` renders the honest
 *   chip: hidden before the first stamp (never a fabricated time),
 *   localized, aria-live polite, and the subtle re-pulse on change.
 *
 * The list framework's reference surface (the partners table) wires
 * the stamp on its page loads; the boards adopt the same pair at
 * their own cadence (the shared vocabulary — never a per-surface
 * re-implementation).
 */
import { useEffect, useRef, useState } from "react";
import type { JSX } from "react";

import { formatDateTime } from "../lib/messages";
import type { Locale } from "../i18n/dictionaries";
import { cx } from "../lib/cx";

/** The stamp-write seam — one call after every successful fetch. */
export function useLastUpdated(): {
  readonly at: string | null;
  stamp: () => void;
} {
  const [at, setAt] = useState<string | null>(null);
  const stamp = useRef(() => setAt(new Date().toISOString())).current;
  return { at, stamp };
}

export function LastUpdatedStamp({
  at,
  label,
  locale,
}: {
  /** The data-fetched-at ISO stamp (null → the chip stays hidden). */
  at: string | null;
  label: string;
  locale: Locale;
}): JSX.Element | null {
  const [pulse, setPulse] = useState(false);
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (at !== null && at !== previous.current) {
      previous.current = at;
      setPulse(true);
      const timer = window.setTimeout(() => {
        setPulse(false);
      }, 600);
      return () => {
        window.clearTimeout(timer);
      };
    }
    return undefined;
  }, [at]);

  if (at === null) {
    return null; // Never a fabricated time before the first fetch.
  }
  return (
    <span
      aria-live="polite"
      data-testid="last-updated-stamp"
      className={cx(
        "inline-flex items-center gap-1 text-xs text-gray-500 transition-opacity duration-300",
        pulse ? "opacity-100" : "opacity-80",
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "inline-block h-1.5 w-1.5 rounded-full",
          pulse ? "bg-primary-600" : "bg-gray-400",
        )}
      />
      {label} {formatDateTime(at, locale)}
    </span>
  );
}
