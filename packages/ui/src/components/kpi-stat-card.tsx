"use client";

/**
 * KpiStatCard (UI-REDESIGN P2) — the dashboard KPI building block:
 * small secondary label · large mono tabular value · delta with direction
 * arrow + semantic color (+green / −red / 0 gray — the §4 financial sign
 * law) · comparison period · optional sparkline slot (Phase-5 charts plug
 * in here; the card never renders charts itself). Full dark-mode support
 * straight from tokens.
 *
 * UI-REDESIGN P8 — the value animates a single 400ms rAF count-up on mount
 * and on value CHANGE (MOTION_GUIDELINES §3.1 scoped exception — ledger and
 * table figures never animate), and flashes a 5% teal wash once when the
 * value changes. Both collapse to instant under prefers-reduced-motion.
 */
import { useEffect, useRef, useState } from "react";
import type { JSX, ReactNode } from "react";

import { cn } from "../utils/cn";
import { Icon } from "../utils/icons";

export interface KpiStatCardProps {
  /** Small secondary label, e.g. "إجمالي المبيعات". */
  label: string;
  /** The big number — pre-formatted string (grouping applied upstream). */
  value: string;
  /** Currency code / unit chip rendered beside the value. */
  unit?: string;
  /** Percentage change vs the comparison period, e.g. 12.4 or -3.1. */
  delta?: number;
  /** Metrics where a decrease is good (expenses, churn): flips colors. */
  invertDelta?: boolean;
  /** e.g. "مقارنة بالشهر الماضي" — xs secondary under the value. */
  comparisonLabel?: string;
  /** Sparkline slot (Phase-5 Sparkline plugs in here). */
  sparkline?: ReactNode;
  className?: string;
  "data-testid"?: string;
}

export function KpiStatCard({
  label,
  value,
  unit,
  delta,
  invertDelta = false,
  comparisonLabel,
  sparkline,
  className,
  ...rest
}: KpiStatCardProps): JSX.Element {
  const direction = delta === undefined || delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  const good = invertDelta ? direction === "down" : direction === "up";
  const deltaTone =
    direction === "flat"
      ? "text-gray-500"
      : good
        ? "text-success-700"
        : "text-danger-700";
  const deltaIcon = direction === "up" ? "arrow-up" : direction === "down" ? "arrow-down" : "minus";

  // P8 — single 400ms count-up on mount/value-change (numeric values only;
  // pre-formatted strings with separators render instantly).
  const numeric = value.replace(/[\d.,\s]/g, "") === "" ? Number(value.replace(/[\s,]/g, "")) : Number.NaN;
  const display = useCountUp(Number.isNaN(numeric) ? null : numeric, value);

  // P8 — one-shot teal flash when the value changes.
  const [flash, setFlash] = useState(false);
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current !== value) {
      prev.current = value;
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 600);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [value]);

  return (
    <div
      className={cn(
        "flex flex-col gap-1 rounded-xl border border-hairline bg-surface-card p-4 shadow-e2 transition-colors duration-[var(--erp-duration-standard)] ease-standard",
        flash && "bg-primary-50",
        className,
      )}
      {...rest}
    >
      <p className="text-xs font-medium text-gray-600">{label}</p>
      <div className="flex items-end justify-between gap-2">
        <p className="flex items-baseline gap-1">
          <span className="font-mono text-2xl font-semibold leading-[var(--erp-leading-heading)] tabular-nums text-gray-900">
            {display}
          </span>
          {unit !== undefined && <span className="text-xs font-medium text-gray-500">{unit}</span>}
        </p>
        {delta !== undefined && (
          <span className={cn("flex items-center gap-0.5 text-xs font-semibold tabular-nums", deltaTone)}>
            {direction !== "flat" && <Icon name={deltaIcon} size={12} aria-hidden="true" />}
            {direction === "flat" ? "0%" : `${Math.abs(delta).toFixed(1)}%`}
          </span>
        )}
      </div>
      {comparisonLabel !== undefined && <p className="text-xs text-gray-500">{comparisonLabel}</p>}
      {sparkline !== undefined && <div className="mt-2">{sparkline}</div>}
    </div>
  );
}

/**
 * The P8 count-up: animates 0→value (or previous→value) over 400ms via
 * rAF, preserving the original string's grouping/decimals shape; renders
 * the raw string instantly for non-numeric values and under
 * prefers-reduced-motion (checked via matchMedia, re-checked each run).
 */
function useCountUp(numeric: number | null, raw: string): string {
  const [display, setDisplay] = useState(raw);
  const fromRef = useRef(0);
  useEffect(() => {
    if (numeric === null || !Number.isFinite(numeric)) {
      setDisplay(raw);
      return;
    }
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(raw);
      return;
    }
    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / 400);
      const eased = 1 - (1 - t) ** 3;
      const current = from + (numeric - from) * eased;
      setDisplay(current.toLocaleString("en-US", { maximumFractionDigits: 2 }));
      if (t < 1) raf = requestAnimationFrame(step);
      else fromRef.current = numeric;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [numeric, raw]);
  return display;
}
