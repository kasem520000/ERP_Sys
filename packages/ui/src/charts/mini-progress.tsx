"use client";

/**
 * MiniProgress (UI-REDESIGN P5) — target-vs-actual quota bar: a thin neutral
 * track, a teal fill, and a dashed target marker. Over-achievement keeps the
 * full fill (never turns red — meeting >100% of a target is not an error);
 * the percentage is REAL TEXT beside the bar (hue never travels alone).
 */
import type { JSX } from "react";
import { useId } from "react";

import { cn } from "../utils/cn";

export interface MiniProgressProps {
  /** Actual value (same unit as target). */
  value: number;
  /** Target value (bar full at 100%). */
  target: number;
  label?: string;
  /** App-formatted percentage (e.g. "78%"); default western digits. */
  formatPercent?: (ratio: number) => string;
  className?: string;
}

export function MiniProgress({
  value,
  target,
  label,
  formatPercent = (ratio) => {
      // eslint-disable-next-line no-restricted-properties -- display ratio percent (aria/UI), not money math (ADR-0009).
      return `${Math.round(ratio * 100)}%`;
    },
  className,
}: MiniProgressProps): JSX.Element {
  const barId = useId();
  const safeTarget = target > 0 ? target : 1;
  const ratio = Math.max(0, value / safeTarget);
  const fillRatio = Math.min(1, ratio);
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {(label !== undefined || ratio > 0) && (
        <div className="flex items-center justify-between gap-2">
          {label !== undefined && <span className="text-xs text-gray-600">{label}</span>}
          <span className="ms-auto font-mono text-xs font-medium tabular-nums text-gray-900">
            {formatPercent(ratio)}
          </span>
        </div>
      )}
      <div
        role="progressbar"
        aria-labelledby={label !== undefined ? barId : undefined}
        aria-valuenow={
        // eslint-disable-next-line no-restricted-properties -- display ratio percent (aria), not money math (ADR-0009).
        Math.round(ratio * 100)
      }
        aria-valuemin={0}
        aria-valuemax={100}
        className="relative h-2 w-full overflow-hidden rounded-full bg-surface-sunken"
      >
        <div
          className="h-full rounded-full bg-primary-600 transition-[width] duration-[var(--erp-duration-base)] ease-standard"
          style={{ width: `${fillRatio * 100}%` }}
        />
        {/* target marker at 100% — dashed edge at the track's end */}
        <span aria-hidden="true" className="absolute inset-y-0 end-0 w-0.5 bg-primary-900/60" />
      </div>
    </div>
  );
}
