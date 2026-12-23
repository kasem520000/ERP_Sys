"use client";

/**
 * Chart theme infrastructure (UI-REDESIGN P5) — the single place charts read
 * design tokens. Series colors come from the §4b chart palette (fixed order);
 * axis/grid/tooltip surfaces re-read the CSS custom properties when the
 * `html.dark` class flips (mutation observer — charts stay theme-correct in
 * both modes without re-mounts). Nothing here hard-codes a hex: the fallback
 * map mirrors tokens.ts byte-for-byte (SSR + no-CSS safety net).
 */
import { useEffect, useState } from "react";
import type { JSX, ReactNode } from "react";

import { borders, colors as tokenColors, surfaces as tokenSurfaces } from "../tokens/tokens";

export const CHART_SERIES = [
  "var(--erp-chart-1)",
  "var(--erp-chart-2)",
  "var(--erp-chart-3)",
  "var(--erp-chart-4)",
  "var(--erp-chart-5)",
  "var(--erp-chart-6)",
] as const;

export const CHART_POSITIVE = "var(--erp-chart-positive)";
export const CHART_NEGATIVE = "var(--erp-chart-negative)";

type Surface = { text: string; grid: string; card: string; border: string };

/** SSR/no-CSS fallbacks read the tokens.ts mirror (byte-verified against
 *  tokens.css) — never a local hex. */
function readSurface(): Surface {
  const read = (name: string, fallback: string): string => {
    if (typeof window === "undefined") return fallback;
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  };
  return {
    text: read("--erp-color-gray-600", tokenColors.gray[600]),
    grid: read("--erp-border-subtle", borders.subtle),
    card: read("--erp-surface-card", tokenSurfaces.card),
    border: read("--erp-border-subtle", borders.subtle),
  };
}

/** Re-reads axis/grid/tooltip surfaces when the dark class flips. */
export function useChartSurface(): Surface {
  const [surface, setSurface] = useState<Surface>(readSurface);
  useEffect(() => {
    setSurface(readSurface());
    const root = document.documentElement;
    const observer = new MutationObserver(() => setSurface(readSurface()));
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return surface;
}

/** Compact tick formatting: 1.2k / 3.4M (Western digits; app may override). */
export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
}

export interface ChartTooltipEntry {
  label: string;
  value: string;
  color: string;
}

/** The chart tooltip: e4 card + hairline border + mono tabular title (RTL). */
export function ChartTooltip({
  title,
  entries,
  dir,
}: {
  title: string;
  entries: ChartTooltipEntry[];
  dir: "rtl" | "ltr";
}): JSX.Element {
  return (
    <div
      dir={dir}
      className="min-w-32 rounded-xl border border-hairline bg-surface-card px-3 py-2 shadow-e4"
    >
      <p className="font-mono text-xs font-semibold tabular-nums text-gray-900">{title}</p>
      <ul className="mt-1 flex flex-col gap-1">
        {entries.map((entry) => (
          <li key={entry.label} className="flex items-center gap-2 text-xs">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-gray-600">{entry.label}</span>
            <span className="ms-auto font-mono tabular-nums text-gray-900">{entry.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Not-enough-data frame — never a blank rectangle (the chart empty law). */
export function ChartEmptyFrame({ message }: { message: string }): JSX.Element {
  return (
    <div className="flex h-60 w-full items-center justify-center rounded-xl border border-dashed border-subtle bg-surface-sunken">
      <p className="text-sm text-gray-500">{message}</p>
    </div>
  );
}

/** Standard chart frame: title row + full-bleed plot + optional legend row. */
export function ChartFrame({
  title,
  description,
  legend,
  children,
  height = 240,
}: {
  title?: string;
  description?: string;
  legend?: ReactNode;
  children: ReactNode;
  height?: number;
}): JSX.Element {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-surface-card p-4 shadow-e2">
      {(title !== undefined || description !== undefined) && (
        <div className="flex min-w-0 flex-col gap-0.5">
          {title !== undefined && (
            <h3 className="truncate text-base font-semibold leading-[var(--erp-leading-heading)] text-gray-900">{title}</h3>
          )}
          {description !== undefined && <p className="text-xs text-gray-600">{description}</p>}
        </div>
      )}
      <div style={{ height }} className="w-full">
        {children}
      </div>
      {legend !== undefined && <div className="flex flex-wrap items-center gap-4">{legend}</div>}
    </div>
  );
}

/** Line-style legend icon (not the default square). */
export function LegendLine({ color }: { color: string }): JSX.Element {
  return <span aria-hidden="true" className="inline-block h-0.5 w-4 rounded-full" style={{ backgroundColor: color }} />;
}
