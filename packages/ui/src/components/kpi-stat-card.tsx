"use client";

/**
 * KpiStatCard (UI-REDESIGN P2) — the dashboard KPI building block:
 * small secondary label · large mono tabular value · delta with direction
 * arrow + semantic color (+green / −red / 0 gray — the §4 financial sign
 * law) · comparison period · optional sparkline slot (Phase-5 charts plug
 * in here; the card never renders charts itself). Full dark-mode support
 * straight from tokens.
 */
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
  return (
    <div
      className={cn(
        "flex flex-col gap-1 rounded-xl border border-hairline bg-surface-card p-4 shadow-e2",
        className,
      )}
      {...rest}
    >
      <p className="text-xs font-medium text-gray-600">{label}</p>
      <div className="flex items-end justify-between gap-2">
        <p className="flex items-baseline gap-1">
          <span className="font-mono text-2xl font-semibold leading-[var(--erp-leading-heading)] tabular-nums text-gray-900">
            {value}
          </span>
          {unit !== undefined && <span className="text-xs font-medium text-gray-500">{unit}</span>}
        </p>
        {delta !== undefined && (
          <span className={cn("flex items-center gap-0.5 text-xs font-semibold tabular-nums", deltaTone)}>
            <Icon name={deltaIcon} size={12} aria-hidden="true" />
            {direction === "flat" ? "0" : `${Math.abs(delta).toFixed(1)}%`}
          </span>
        )}
      </div>
      {comparisonLabel !== undefined && <p className="text-xs text-gray-500">{comparisonLabel}</p>}
      {sparkline !== undefined && <div className="mt-2">{sparkline}</div>}
    </div>
  );
}
