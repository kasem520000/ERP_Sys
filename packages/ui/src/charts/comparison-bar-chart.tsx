"use client";

/**
 * ComparisonBarChart (UI-REDESIGN P5) — month-vs-month / branch-vs-branch
 * comparisons. Vertical bars by default; `horizontal` for long Arabic
 * category labels (labels read horizontally instead of rotating).
 */
import type { JSX } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useDirection } from "../utils/direction";
import { CHART_SERIES, ChartEmptyFrame, ChartTooltip, formatCompact, useChartSurface } from "./chart-theme";

export interface ComparisonSeries {
  label: string;
  /** Keys are category labels; values are numbers. */
  points: Array<{ x: string; y: number }>;
}

export interface ComparisonBarChartProps {
  series: ComparisonSeries[];
  horizontal?: boolean;
  formatValue?: (value: number) => string;
  emptyMessage?: string;
  height?: number;
}

export function ComparisonBarChart({
  series,
  horizontal = false,
  formatValue = formatCompact,
  emptyMessage = "لا توجد بيانات كافية / Not enough data",
  height = 240,
}: ComparisonBarChartProps): JSX.Element {
  const dir = useDirection();
  const rtl = dir === "rtl";
  const surface = useChartSurface();

  if (series.length === 0 || series.every((s) => s.points.length === 0)) {
    return <ChartEmptyFrame message={emptyMessage} />;
  }

  const order = series[0]?.points.map((p) => p.x) ?? [];
  const rows = order.map((x) => {
    const row: Record<string, number | string> = { x };
    for (const s of series) {
      const hit = s.points.find((p) => p.x === x);
      if (hit !== undefined) row[s.label] = hit.y;
    }
    return row;
  });

  return (
    <span dir="ltr" data-chart-plot="true" className="block h-full w-full"><ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={rows}
        layout={horizontal ? "vertical" : "horizontal"}
        margin={
          // rtl-exempt: recharts margin API keys (canvas insets mirrored via the rtl flag)
          { top: 8, right: rtl ? 0 : 8, left: rtl ? 8 : 0, bottom: 0 }
        }
      >
        <CartesianGrid strokeDasharray="3 3" stroke={surface.grid} vertical={horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" tickFormatter={formatValue} tick={{ fill: surface.text, fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis
              type="category"
              dataKey="x"
              // rtl-exempt: recharts orientation API key (axis side mirrored via the rtl flag)
          orientation={rtl ? "right" : "left"}
              width={110}
              tick={{ fill: surface.text, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
          </>
        ) : (
          <>
            <XAxis dataKey="x" reversed={rtl} tick={{ fill: surface.text, fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis
              // rtl-exempt: recharts orientation API key (axis side mirrored via the rtl flag)
          orientation={rtl ? "right" : "left"}
              tickFormatter={formatValue}
              tick={{ fill: surface.text, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={48}
            />
          </>
        )}
        <Tooltip
          cursor={{ fill: surface.grid, opacity: 0.4 }}
          content={({ active, payload, label }) => {
            if (active !== true || payload === undefined || payload.length === 0) return null;
            return (
              <ChartTooltip
                dir={dir}
                title={String(label)}
                entries={payload.map((p) => ({
                  label: String(p.name),
                  value: formatValue(Number(p.value)),
                  color: String(p.color ?? CHART_SERIES[0]),
                }))}
              />
            );
          }}
        />
        {series.map((s, i) => (
          <Bar
            key={s.label}
            dataKey={s.label}
            name={s.label}
            fill={CHART_SERIES[i % CHART_SERIES.length]}
            radius={horizontal ? 0 : [4, 4, 0, 0]}
            maxBarSize={40}
          />
        ))}
      </BarChart>
    </ResponsiveContainer></span>
  );
}
