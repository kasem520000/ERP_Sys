"use client";

/**
 * CashflowComposedChart (UI-REDESIGN P5) — net-flow bars (positive green /
 * negative red BY SIGN — the §4 financial law inside charts) + the cumulative
 * balance line on a second axis; the area below zero gets a faint red
 * reference wash so deficit periods read instantly.
 */
import type { JSX } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useDirection } from "../utils/direction";
import { LRI, PDI } from "../utils/bidi";
import {
  CHART_NEGATIVE,
  CHART_POSITIVE,
  CHART_SERIES,
  ChartEmptyFrame,
  ChartTooltip,
  LegendLine,
  formatCompact,
  useChartSurface,
} from "./chart-theme";

export interface CashflowPoint {
  x: string;
  flow: number;
  cumulative: number;
}

export interface CashflowComposedChartProps {
  points: CashflowPoint[];
  labels: { flow: string; cumulative: string };
  formatValue?: (value: number) => string;
  emptyMessage?: string;
  height?: number;
}

/** Tick labels are LTR-isolated so the minus sign never flips in RTL. */
const ltrTick = (value: number): string => `${LRI}${formatCompact(value)}${PDI}`;

export function CashflowComposedChart({
  points,
  labels,
  formatValue = formatCompact,
  emptyMessage = "لا توجد بيانات كافية / Not enough data",
  height = 240,
}: CashflowComposedChartProps): JSX.Element {
  const dir = useDirection();
  const rtl = dir === "rtl";
  const surface = useChartSurface();

  if (points.length < 2) return <ChartEmptyFrame message={emptyMessage} />;

  const data = rtl ? [...points].reverse() : points;
  const minCumulative = Math.min(0, ...points.map((p) => p.cumulative));
  const maxCumulative = Math.max(0, ...points.map((p) => p.cumulative));
  const flowExtent = Math.max(...points.map((p) => Math.abs(p.flow)));
  const cumulativeRange = maxCumulative - minCumulative || 1;
  // scale the flow axis so bars never dwarf the balance line
  const flowMax = Math.max(flowExtent, cumulativeRange / 6);

  return (
    <div className="flex flex-col gap-2">
      <span dir="ltr" data-chart-plot="true" className="block h-full w-full"><ResponsiveContainer width="100%" height={height - 24}>
        <ComposedChart data={data} margin={{
          // rtl-exempt: recharts margin API keys (canvas insets mirrored via the rtl flag)
          top: 8, right: rtl ? 0 : 8, left: rtl ? 8 : 0, bottom: 0,
        }}>
        <CartesianGrid strokeDasharray="3 3" stroke={surface.grid} vertical={false} />
        <XAxis dataKey="x" reversed={rtl} tick={{ fill: surface.text, fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis
          yAxisId="flow"
          // rtl-exempt: recharts orientation API key (axis side mirrored via the rtl flag)
          orientation={rtl ? "right" : "left"}
          tickFormatter={ltrTick}
          tick={{ fill: surface.text, fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          width={48}
          domain={[-flowMax, flowMax]}
        />
        <YAxis
          yAxisId="cumulative"
          // rtl-exempt: recharts orientation API key (axis side mirrored via the rtl flag)
          orientation={rtl ? "left" : "right"}
          tickFormatter={ltrTick}
          tick={{ fill: surface.text, fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          width={48}
        />
        {/* faint deficit wash under zero */}
        <ReferenceArea yAxisId="flow" y1={-flowMax} y2={0} fill={CHART_NEGATIVE} fillOpacity={0.05} stroke="none" ifOverflow="extendDomain" />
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
        <Bar
          yAxisId="flow"
          dataKey="flow"
          name={labels.flow}
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
        >
          {data.map((point, i) => (
            <Cell key={`${point.x}-${i}`} fill={point.flow < 0 ? CHART_NEGATIVE : CHART_POSITIVE} />
          ))}
        </Bar>
        <Line
          yAxisId="cumulative"
          type="monotone"
          dataKey="cumulative"
          name={labels.cumulative}
          stroke={CHART_SERIES[1]}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 0 }}
        />
      </ComposedChart>
      </ResponsiveContainer></span>
      {/* RTL-safe custom legend (recharts' built-in overlaps long Arabic
          labels) — line icons, flex-wrap, never stacked on top of each other */}
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex items-center gap-2 text-xs text-gray-600">
          <LegendLine color={CHART_POSITIVE} />
          {labels.flow}
        </span>
        <span className="flex items-center gap-2 text-xs text-gray-600">
          <LegendLine color={CHART_SERIES[1]} />
          {labels.cumulative}
        </span>
      </div>
    </div>
  );
}
