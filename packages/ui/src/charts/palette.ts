"use client";

/**
 * Chart palette runtime (UI-REDESIGN Phase 5): charts read their colors from
 * the CSS custom properties (`--erp-chart-*`) so light/dark re-binds apply
 * with zero prop drilling — `useChartPalette()` resolves the live computed
 * values and re-resolves when the `html.dark` class flips (MutationObserver).
 * The tokens.ts `charts` export is the SSR/no-DOM fallback (same values).
 */
import { useEffect, useState } from "react";

import { charts as fallbackCharts, colors as fallbackColors } from "../tokens/tokens";

export interface ChartPalette {
  /** The fixed series ordering — chart-1..chart-6. */
  series: readonly string[];
  positive: string;
  negative: string;
  /** Grid/axis chrome (subtle border token). */
  grid: string;
  axisLabel: string;
}

const FALLBACK: ChartPalette = {
  series: fallbackCharts.series,
  positive: fallbackCharts.positive,
  negative: fallbackCharts.negative,
  grid: fallbackColors.gray[200],
  axisLabel: fallbackColors.gray[600],
};

function resolve(): ChartPalette {
  if (typeof window === "undefined") return FALLBACK;
  const style = window.getComputedStyle(document.documentElement);
  const read = (name: string): string | null => {
    const value = style.getPropertyValue(name).trim();
    return value === "" ? null : value;
  };
  const series = [1, 2, 3, 4, 5, 6].map((i) => read(`--erp-chart-${i}`));
  const positive = read("--erp-chart-positive");
  const negative = read("--erp-chart-negative");
  const grid = read("--erp-border-subtle");
  const axisLabel = read("--erp-color-gray-600");
  if (series.some((value) => value === null) || positive === null || negative === null) {
    return FALLBACK;
  }
  return {
    series: series as string[],
    positive,
    negative,
    grid: grid ?? FALLBACK.grid,
    axisLabel: axisLabel ?? FALLBACK.axisLabel,
  };
}

/** Live chart palette — follows the active light/dark scope. */
export function useChartPalette(): ChartPalette {
  const [palette, setPalette] = useState<ChartPalette>(FALLBACK);
  useEffect(() => {
    setPalette(resolve());
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => setPalette(resolve()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return palette;
}

/** Compact latin-digit axis formatter (1.2K / 3.4M) — app-overridable. */
export function formatCompactAxis(value: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}
