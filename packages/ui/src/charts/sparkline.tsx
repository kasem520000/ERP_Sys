"use client";

/**
 * Sparkline (UI-REDESIGN P5) — the 80×28 KPI thumbnail line (no axes, no
 * grid, no tooltip): plugs into KpiStatCard's sparkline slot. Color follows
 * the KPI's delta tone when provided (financial sign law). A minimal
 * LineChart does the drawing (recharts ships no dedicated spark component).
 */
import type { JSX } from "react";
import { Line, LineChart, ResponsiveContainer } from "recharts";

import { CHART_NEGATIVE, CHART_POSITIVE, CHART_SERIES } from "./chart-theme";

export interface SparklineProps {
  values: number[];
  tone?: "positive" | "negative" | "neutral";
  width?: number;
  height?: number;
}

export function Sparkline({
  values,
  tone = "neutral",
  width = 80,
  height = 28,
}: SparklineProps): JSX.Element {
  if (values.length < 2) return <span style={{ width, height }} aria-hidden="true" />;
  const stroke =
    tone === "positive" ? CHART_POSITIVE : tone === "negative" ? CHART_NEGATIVE : CHART_SERIES[0];
  const data = values.map((y, i) => ({ i, y }));
  return (
    <span style={{ width, height }} aria-hidden="true" className="block">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, right: 0, bottom: 2, left: 0 }}>
          <Line dataKey="y" stroke={stroke} strokeWidth={2} type="monotone" dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </span>
  );
}
