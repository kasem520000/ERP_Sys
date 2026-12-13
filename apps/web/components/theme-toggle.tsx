"use client";

/**
 * PHASE-062 (W-210 — T-02, CR-32; TB-01): the theme toggle — the app-wide
 * dark mode control. THE LAWS:
 *
 * 1. THE INSTANT SWITCH: the toggle swaps the html.dark class directly
 *    (the tokens re-bind through the var() chain — no reload, no
 *    re-render of the tree; only the CSS custom properties move).
 * 2. THE PERSISTENCE LADDER: localStorage FIRST (the next paint reads it
 *    before the network — the no-FOUC bootstrap in the root layout),
 *    the server row SECOND (user_ui_preferences.theme through the
 *    /api/v1/ux/preferences self-plane — the cross-device sync; a
 *    failed sync NEVER rolls the local choice back: the local state is
 *    the source of truth for the current session, the server row
 *    catches up).
 * 3. THE SYSTEM OPTION: light | dark | system — 'system' follows the OS
 *    preference live (the matchMedia listener keeps the class in sync
 *    while the tab is open).
 * 4. THE ACCESSIBLE FLOOR (TB-13): aria-pressed + the visible label +
 *    the density-law touch target; the segmented group carries the
 *    role + the label.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { bffFetch } from "../lib/client-api";

export type ThemePreference = "light" | "dark" | "system";

const STORAGE_KEY = "erp.theme";

function applyPreference(pref: ThemePreference): void {
  const root = document.documentElement;
  const dark =
    pref === "dark" ||
    (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  root.classList.toggle("dark", dark);
}

export function ThemeToggle({
  labelLight,
  labelDark,
  labelSystem,
}: {
  readonly labelLight: string;
  readonly labelDark: string;
  readonly labelSystem: string;
}): JSX.Element {
  const [pref, setPref] = useState<ThemePreference>("system");

  // Mount: read the persisted state (the bootstrap script already applied
  // the class; this reconciles the control's own state).
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "light" || stored === "dark" || stored === "system") {
        setPref(stored);
      }
    } catch {
      // storage unavailable (private mode) — the in-memory default stands.
    }
  }, []);

  // The system-follow listener: while pref === 'system', OS changes move
  // the class live (the instant-switch law).
  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyPreference("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  const choose = useCallback((next: ThemePreference) => {
    setPref(next);
    applyPreference(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage unavailable — the session-scoped choice still applies.
    }
    // The server sync (fire-and-forget; a failure never rolls back —
    // law 2; the endpoint is the ux preferences self-plane).
    void bffFetch("ux/preferences", { method: "PUT", body: { theme: next } }).catch(
      () => undefined,
    );
  }, []);

  const options: ReadonlyArray<{ value: ThemePreference; label: string }> = [
    { value: "light", label: labelLight },
    { value: "dark", label: labelDark },
    { value: "system", label: labelSystem },
  ];

  return (
    <div
      role="group"
      aria-label={labelSystem}
      data-testid="theme-toggle"
      className="inline-flex items-center overflow-hidden rounded-md border border-default bg-surface-card"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => choose(option.value)}
          aria-pressed={pref === option.value}
          className="min-h-[var(--erp-density-touch-target)] px-2 py-1 text-xs outline-none hover:bg-surface-sunken aria-pressed:bg-primary-600 aria-pressed:text-white"
        >
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  );
}
