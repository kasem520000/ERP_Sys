"use client";

/**
 * TrendLineChart (UI-REDESIGN P5) — the time-series workhorse (sales,
 * collections): monotone 2px lines, dots on hover only, horizontal dotted
 * grid, compact Y ticks, optional moving-average line. RTL: the X order
 * reverses and the Y axis moves to the right edge (Recharts is LTR-blind —
 * the component owns directionality).
 */
import type { JSX } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useDirection } from "../utils/direction";
import {
  CHART_SERIES,
  ChartEmptyFrame,
  ChartTooltip,
  formatCompact,
  useChartSurface,
} from "./chart-theme";

export interface TrendSeries {
  label: string;
  /** Keys are x labels in chronological order; values are numbers. */
  points: Array<{ x: string; y: number }>;
}

export interface TrendLineChartProps {
  series: TrendSeries[];
  /** Optional moving-average series label appended to the legend. */
  movingAverage?: { label: string; points: Array<{ x: string; y: number }> };
  /** Value formatter for tooltips/ticks (default: compact western). */
  formatValue?: (value: number) => string;
  emptyMessage?: string;
  area?: boolean;
  height?: number;
}

export function TrendLineChart({
  series,
  movingAverage,
  formatValue = formatCompact,
  emptyMessage = "لا توجد بيانات كافية / Not enough data",
  area = false,
  height = 240,
}: TrendLineChartProps): JSX.Element {
  const dir = useDirection();
  const rtl = dir === "rtl";
  const surface = useChartSurface();

  if (series.length === 0 || series.every((s) => s.points.length < 2)) {
    return <ChartEmptyFrame message={emptyMessage} />;
  }

  // merge onto one row-per-x grid (series may have gaps)
  const order = series[0]?.points.map((p) => p.x) ?? [];
  const rows = order.map((x) => {
    const row: Record<string, number | string> = { x };
    for (const s of series) {
      const hit = s.points.find((p) => p.x === x);
      if (hit !== undefined) row[s.label] = hit.y;
    }
    if (movingAverage !== undefined) {
      const hit = movingAverage.points.find((p) => p.x === x);
      if (hit !== undefined) row[movingAverage.label] = hit.y;
    }
    return row;
  });
  const data = rtl ? [...rows].reverse() : rows;

  return (
    <span dir="ltr" data-chart-plot="true" className="block h-full w-full"><ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={
          // rtl-exempt: recharts margin API keys (canvas insets mirrored via the rtl flag)
          { top: 8, right: rtl ? 0 : 8, left: rtl ? 8 : 0, bottom: 0 }
        }>
        <CartesianGrid strokeDasharray="3 3" stroke={surface.grid} vertical={false} />
        <XAxis
          dataKey="x"
          reversed={rtl}
          tick={{ fill: surface.text, fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          // rtl-exempt: recharts orientation API key (axis side mirrored via the rtl flag)
          orientation={rtl ? "right" : "left"}
          tickFormatter={formatValue}
          tick={{ fill: surface.text, fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          width={48}
        />
        <Tooltip
          cursor={{ stroke: surface.grid, strokeDasharray: "3 3" }}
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
        {series.map((s, i) =>
          area && i === 0 ? (
            <Area
              key={s.label}
              type="monotone"
              dataKey={s.label}
              name={s.label}
              stroke={CHART_SERIES[i % CHART_SERIES.length]}
              fill={CHART_SERIES[i % CHART_SERIES.length]}
              fillOpacity={0.08}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0 }}
            />
          ) : (
            <Line
              key={s.label}
              type="monotone"
              dataKey={s.label}
              name={s.label}
              stroke={CHART_SERIES[i % CHART_SERIES.length]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0 }}
            />
          ),
        )}
        {movingAverage !== undefined && (
          <Line
            type="monotone"
            dataKey={movingAverage.label}
            name={movingAverage.label}
            stroke={CHART_SERIES[3 % CHART_SERIES.length]}
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
        )}
      </ComposedChart>
    </ResponsiveContainer></span>
  );
}
