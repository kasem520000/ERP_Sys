"use client";

/**
 * KpiStatCard (UI-REDESIGN Phase 2 — COMPONENT_CATALOG row): the analytics
 * KPI tile. Label (xs secondary) → value (mono tabular-nums, large) → delta
 * with a directional glyph + semantic color (positive green / negative red /
 * zero gray — the §4 financial sign law, deltas included) → comparison
 * period caption. `sparkline` accepts a chart layer node (Phase 5 Sparkline).
 *
 * Headless by contract: values arrive as pre-localized strings (the app owns
 * numerals preference); the card never formats money itself.
 */
import type { JSX, ReactNode } from "react";

import { cn } from "../utils/cn";
import { Icon } from "../utils/icons";
import { Card, CardContent } from "./card";

export type KpiTrend = "up" | "down" | "flat";

export interface KpiStatCardProps {
  /** Small secondary label (e.g. "صافي المبيعات / Net sales"). */
  label: string;
  /** Pre-localized display value — rendered mono + tabular-nums. */
  value: string;
  /** Signed delta percentage, pre-localized (e.g. "+12.4%"). */
  delta?: string;
  /** Delta direction — drives glyph + semantic color (never color alone). */
  trend?: KpiTrend;
  /** Comparison caption (e.g. "مقارنة بالربع السابق / vs last quarter"). */
  caption?: string;
  /** Chart-layer slot (the Phase 5 Sparkline, 80×28). */
  sparkline?: ReactNode;
  /** Optional start-of-line glyph (registry icon). */
  icon?: Parameters<typeof Icon>[0]["name"];
  className?: string;
  /** Stable play-function target (visual-harness conventions). */
  "data-testid"?: string;
}

const TREND_STYLE: Record<KpiTrend, { icon: "trending-up" | "trending-down" | "minus"; className: string }> = {
  up: { icon: "trending-up", className: "text-success-700" },
  down: { icon: "trending-down", className: "text-danger-700" },
  flat: { icon: "minus", className: "text-gray-500" },
};

export function KpiStatCard({
  label,
  value,
  delta,
  trend = "flat",
  caption,
  sparkline,
  icon,
  className,
  ...rest
}: KpiStatCardProps): JSX.Element {
  const trendStyle = TREND_STYLE[trend];
  return (
    <Card className={cn("gap-0", className)} {...rest}>
      <CardContent className="gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-gray-600">{label}</span>
          {icon !== undefined && (
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
              <Icon name={icon} size={16} />
            </span>
          )}
        </div>
        <p dir="ltr" className="font-mono text-2xl font-semibold tabular-nums text-gray-900">
          {value}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {delta !== undefined && (
            <span
              dir="ltr"
              className={cn(
                "inline-flex items-center gap-1 font-mono text-xs font-medium tabular-nums",
                trendStyle.className,
              )}
            >
              <Icon name={trendStyle.icon} size={12} />
              {delta}
            </span>
          )}
          {caption !== undefined && <span className="text-xs text-gray-500">{caption}</span>}
        </div>
        {sparkline !== undefined && <div className="mt-2">{sparkline}</div>}
      </CardContent>
    </Card>
  );
}
