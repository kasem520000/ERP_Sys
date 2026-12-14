"use client";

/**
 * PHASE-062 (W-221 — T-13; TB-16 — the product tours): the step-by-step
 * SPOTLIGHT engine — one generic, keyboard-first overlay the surfaces
 * compose (never a per-surface re-implementation):
 *
 * - THE SPOTLIGHT: the target element's rect gets a focus ring and the
 *   four-pane backdrop dims everything else; a missing/zero-rect target
 *   (jsdom, a hidden mobile rail) degrades to the CENTERED card — the
 *   tour never crashes on layout.
 * - THE KEYBOARD FLOOR (TB-14): the dialog owns focus (role="dialog"
 *   aria-modal, the card focuses on mount and on every step move);
 *   ArrowRight/Enter advance, ArrowLeft backs, Escape skips.
 * - THE PERSISTENCE: the dismissal (done OR skipped) lands in
 *   localStorage under `erp.tour.<key>.state` — a surface renders its
 *   tour only when the state is absent; replayTours() (the help
 *   center's own door) clears the family honestly.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { JSX } from "react";

import { Button, Icon } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";

export interface TourStep {
  /** A document.querySelector() string for the spotlight target; an
   * absent target renders the centered card (the degrade floor). */
  readonly target?: string;
  readonly title: string;
  readonly body: string;
}

const TOUR_STORAGE_PREFIX = "erp.tour.";

export function tourState(key: string): "done" | "skipped" | null {
  if (typeof window === "undefined") {
    return "done";
  }
  const raw = window.localStorage.getItem(`${TOUR_STORAGE_PREFIX}${key}.state`);
  return raw === "done" || raw === "skipped" ? raw : null;
}

/** The help center's replay door — clears the whole family's states. */
export function replayTours(): void {
  if (typeof window === "undefined") {
    return;
  }
  for (const storageKey of Object.keys(window.localStorage)) {
    if (storageKey.startsWith(TOUR_STORAGE_PREFIX)) {
      window.localStorage.removeItem(storageKey);
    }
  }
}

interface Rect {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

export function ProductTour({
  locale,
  tourKey,
  steps,
}: {
  locale: Locale;
  tourKey: string;
  steps: readonly TourStep[];
}): JSX.Element | null {
  const d = getDictionary(locale);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // The auto-start: only when THIS tour was never dismissed.
    if (tourState(tourKey) === null) {
      setOpen(true);
    }
  }, [tourKey]);

  const close = useCallback(
    (state: "done" | "skipped"): void => {
      window.localStorage.setItem(`${TOUR_STORAGE_PREFIX}${tourKey}.state`, state);
      setOpen(false);
    },
    [tourKey],
  );

  // The spotlight target's rect — recomputed every step move and on
  // resize/scroll (the pane law: the backdrop follows the target).
  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    const step = steps[index];
    const target = step?.target;
    if (target === undefined) {
      setRect(null);
      return;
    }
    const measure = (): void => {
      const el = document.querySelector(target);
      if (el === null) {
        setRect(null);
        return;
      }
      const box = el.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) {
        setRect(null);
        return;
      }
      setRect({ top: box.top, left: box.left, width: box.width, height: box.height });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [index, open, steps]);

  // The focus floor: the card owns the dialog focus on every move.
  useLayoutEffect(() => {
    if (open) {
      cardRef.current?.focus();
    }
  }, [index, open]);

  if (!open) {
    return null;
  }
  const step = steps[index];
  if (step === undefined) {
    return null;
  }
  const isLast = index === steps.length - 1;

  const paneBase = (): React.CSSProperties => ({
    position: "fixed",
    inset: "0",
    pointerEvents: "auto",
    background: "rgb(3 7 18 / 0.45)",
  });
  const backdropPanes: ReadonlyArray<{ key: string; style: React.CSSProperties }> = rect
    ? [
        // above the target
        { key: "top", style: { ...paneBase(), height: `${Math.max(rect.top, 0)}px` } },
        // below the target
        {
          key: "bottom",
          style: { ...paneBase(), top: `${rect.top + rect.height}px`, height: `${Math.max(window.innerHeight - rect.top - rect.height, 0)}px` },
        },
        // start side of the target
        {
          key: "start",
          style: { ...paneBase(), top: `${rect.top}px`, height: `${rect.height}px`, width: `${Math.max(rect.left, 0)}px` },
        },
        // end side of the target
        {
          key: "end",
          style: { ...paneBase(), top: `${rect.top}px`, height: `${rect.height}px`, left: `${rect.left + rect.width}px`, width: `${Math.max(window.innerWidth - rect.left - rect.width, 0)}px` },
        },
      ]
    : [{ key: "full", style: paneBase() }];

  return (
    <div role="dialog" aria-modal="true" aria-label={step.title} className="contents">
      {backdropPanes.map((pane) => (
        <div key={pane.key} style={pane.style} />
      ))}
      {rect !== null && (
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            top: `${rect.top - 4}px`,
            left: `${rect.left - 4}px`,
            width: `${rect.width + 8}px`,
            height: `${rect.height + 8}px`,
            pointerEvents: "none",
          }}
          className="rounded-xl ring-4 ring-primary-600"
        />
      )}
      <div
        ref={cardRef}
        tabIndex={-1}
        role="document"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            close("skipped");
          } else if (event.key === "Enter" || event.key === "ArrowRight") {
            if (isLast) {
              close("done");
            } else {
              setIndex(index + 1);
            }
          } else if (event.key === "ArrowLeft" && index > 0) {
            setIndex(index - 1);
          }
        }}
        className="fixed bottom-6 left-1/2 z-[calc(var(--erp-z-toast)+1)] w-[min(92vw,26rem)] -translate-x-1/2 rounded-lg border border-default bg-surface-card p-4 shadow-e2 outline-none print:hidden"
      >
        <p className="flex items-center gap-2 text-xs font-medium text-primary-700">
          <Icon name="sparkles" size={14} aria-hidden="true" />
          {d.tourProgress.replace("{n}", String(index + 1)).replace("{total}", String(steps.length))}
        </p>
        <h2 className="mt-1 text-md font-semibold text-gray-900">{step.title}</h2>
        <p className="mt-1 text-sm text-gray-600">{step.body}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => close("skipped")}>
            {d.tourSkip}
          </Button>
          <div className="flex items-center gap-2">
            {index > 0 && (
              <Button type="button" variant="secondary" size="sm" onClick={() => setIndex(index - 1)}>
                {d.tourBack}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (isLast) {
                  close("done");
                } else {
                  setIndex(index + 1);
                }
              }}
            >
              {isLast ? d.tourDone : d.tourNext}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
