"use client";

/**
 * CategoryDonutChart (UI-REDESIGN P5) — distribution (sales by item, expenses
 * by category) with a side legend carrying percentages AND values (hue never
 * travels alone — legend labels + tooltip disambiguate every slice).
 */
import type { JSX } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { useDirection } from "../utils/direction";
import { CHART_SERIES, ChartEmptyFrame, ChartTooltip, formatCompact, useChartSurface } from "./chart-theme";

export interface DonutSlice {
  label: string;
  value: number;
}

export interface CategoryDonutChartProps {
  slices: DonutSlice[];
  /** Center total label (e.g. "إجمالي المبيعات"). */
  centerLabel?: string;
  formatValue?: (value: number) => string;
  emptyMessage?: string;
  height?: number;
}

export function CategoryDonutChart({
  slices,
  centerLabel,
  formatValue = formatCompact,
  emptyMessage = "لا توجد بيانات كافية / Not enough data",
  height = 240,
}: CategoryDonutChartProps): JSX.Element {
  const dir = useDirection();
  const surface = useChartSurface();

  const visible = slices.filter((s) => s.value > 0);
  if (visible.length < 2) return <ChartEmptyFrame message={emptyMessage} />;

  const total = visible.reduce((sum, s) => sum + s.value, 0);

  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <div className="relative" style={{ height, width: height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip
              content={({ active, payload }) => {
                if (active !== true || payload === undefined || payload.length === 0) return null;
                const slice = payload[0];
                if (slice === undefined) return null;
                return (
                  <ChartTooltip
                    dir={dir}
                    title={String(slice.name)}
                    entries={[
                      {
                        label: "القيمة / value",
                        value: formatValue(Number(slice.value)),
                        color: String(slice.payload?.fill ?? CHART_SERIES[0]),
                      },
                    ]}
                  />
                );
              }}
            />
            <Pie
              data={visible}
              dataKey="value"
              nameKey="label"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={2}
              stroke={surface.card}
              strokeWidth={2}
            >
              {visible.map((slice, i) => (
                <Cell key={slice.label} fill={CHART_SERIES[i % CHART_SERIES.length]} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        {centerLabel !== undefined && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-lg font-semibold tabular-nums text-gray-900">{formatValue(total)}</span>
            <span className="max-w-24 truncate text-xs text-gray-600">{centerLabel}</span>
          </div>
        )}
      </div>
      <ul className="flex min-w-40 flex-col gap-2">
        {visible.map((slice, i) => (
          <li key={slice.label} className="flex items-center gap-2 text-sm">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: CHART_SERIES[i % CHART_SERIES.length] }}
            />
            <span className="truncate text-gray-700">{slice.label}</span>
            <span className="ms-auto flex items-baseline gap-1">
              <span className="font-mono text-sm tabular-nums text-gray-900">{formatValue(slice.value)}</span>
              <span className="text-xs text-gray-500 tabular-nums">
                {((slice.value / total) * 100).toFixed(0)}%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
