"use client";

/**
 * PHASE-062 (W-220 — T-12, D-11; TB-02/DF-13): THE PWA REGISTRATION —
 * the shell's install surface: registers /sw.js (the offline-landing
 * worker — the PWA is the shell, never a second offline engine) once
 * per session, production-only (the dev server's HMR socket and the
 * worker's passthrough would fight — the honest boundary; the
 * manifest itself installs in every mode).
 *
 * The registration failure degrades silently (a browser without SW
 * support, or a restrictive context, keeps the plain web app — the
 * polling-fallback law's own family).
 */
import { useEffect } from "react";
import type { JSX } from "react";

export function PwaRegister(): JSX.Element | null {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator) ||
      process.env.NODE_ENV !== "production"
    ) {
      return;
    }
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      // The silent degrade — never a UI failure for a missing worker.
    });
  }, []);
  return null;
}
