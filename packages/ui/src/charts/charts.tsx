"use client";

/**
 * The chart layer (UI-REDESIGN Phase 5 — COMPONENT_CATALOG rows): six
 * token-driven Recharts components. Binding rules (DESIGN_SYSTEM Visual
 * Language 2.0):
 *   - colors come from the FIXED chart palette (useChartPalette — light/dark
 *     aware); financial flow charts swap in positive/negative, never teal;
 *   - 2px monotone lines, dots on hover only, horizontal dashed grid only;
 *   - custom tooltip = card surface + e4 shadow + mono tabular values;
 *   - RTL: time axes reverse and the Y axis flips to the right edge;
 *   - empty data renders a framed "not enough data" message, never a void.
 */
import type { JSX, ReactNode } from "react";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { cn } from "../utils/cn";
import { useDirection } from "../utils/direction";
import { formatCompactAxis, useChartPalette } from "./palette";

export { formatCompactAxis, useChartPalette } from "./palette";
export type { ChartPalette } from "./palette";

const DEFAULT_EMPTY = "لا توجد بيانات كافية";

/* ------------------------------------------------------------------ frame */

export interface ChartFrameProps {
  height?: string;
  emptyLabel?: string;
  hasData: boolean;
  children: ReactNode;
  className?: string;
  "data-testid"?: string;
}

function ChartFrame({
  height = "h-60",
  emptyLabel = DEFAULT_EMPTY,
  hasData,
  children,
  className,
  ...rest
}: ChartFrameProps): JSX.Element {
  return (
    <div
      className={cn("flex w-full flex-col rounded-xl border-subtle bg-surface-card", height, className)}
      {...rest}
    >
      {hasData ? (
        children
      ) : (
        <div className="flex flex-1 items-center justify-center p-4">
          <p className="text-center text-sm text-gray-500">{emptyLabel}</p>
        </div>
      )}
    </div>
  );
}

interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown>;
}

function ChartTooltipContent({
  active,
  payload,
  label,
  labelFormatter,
  valueFormatter,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  labelFormatter?: (label: string | number) => string;
  valueFormatter?: (value: number | string) => string;
}): JSX.Element | null {
  if (active !== true || payload === undefined || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-subtle bg-surface-card px-3 py-2 shadow-e4">
      {label !== undefined && (
        <p className="mb-1 text-xs font-semibold text-gray-900">
          {labelFormatter !== undefined ? labelFormatter(label) : label}
        </p>
      )}
      <ul className="flex flex-col gap-1">
        {payload.map((entry, i) => (
          <li key={`${entry.name}-${i}`} className="flex items-center gap-2 text-xs text-gray-700">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: entry.color }} />
            <span>{entry.name}</span>
            <span dir="ltr" className="ms-auto font-mono font-medium tabular-nums text-gray-900">
              {valueFormatter !== undefined && entry.value !== undefined
                ? valueFormatter(entry.value)
                : String(entry.value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------- TrendLineChart */

export interface TrendSeries {
  /** Data key inside each point object. */
  key: string;
  /** Series label (tooltip/legend). */
  label: string;
  /** Area fill under the line (first series only, usually). */
  area?: boolean;
  /** Palette index 0-5 — defaults to the declaration order (fixed ladder). */
  colorIndex?: number;
}

export interface TrendLineChartProps {
  data: Array<Record<string, number | string>>;
  xKey: string;
  series: TrendSeries[];
  /** Compact axis formatter override (defaults 1.2K / 3.4M). */
  valueFormatter?: (value: number) => string;
  emptyLabel?: string;
  className?: string;
  "data-testid"?: string;
}

/** TrendLineChart — sales/collections time series (line, optional area). */
export function TrendLineChart({
  data,
  xKey,
  series,
  valueFormatter = formatCompactAxis,
  emptyLabel,
  className,
  ...rest
}: TrendLineChartProps): JSX.Element {
  const palette = useChartPalette();
  const dir = useDirection();
  const rtl = dir === "rtl";
  return (
    <ChartFrame hasData={data.length > 0} emptyLabel={emptyLabel} className={className} {...rest}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid stroke={palette.grid} strokeDasharray="4 4" vertical={false} />
          <XAxis
            dataKey={xKey}
            reversed={rtl}
            tick={{ fill: palette.axisLabel, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            // rtl-exempt: Recharts axis placement — the flip IS the RTL handling (tested AR+EN).
            orientation={rtl ? "right" : "left"}
            tickFormatter={valueFormatter}
            tick={{ fill: palette.axisLabel, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={48}
          />
          <Tooltip
            cursor={{ stroke: palette.grid }}
            content={
              <ChartTooltipContent
                valueFormatter={(value) => valueFormatter(Number(value))}
              />
            }
          />
          {series.map((s, i) => {
            const color = palette.series[s.colorIndex ?? i] ?? palette.series[0];
            return (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0 }}
              />
            );
          })}
        </LineChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/* -------------------------------------------------- ComparisonBarChart */

export interface ComparisonBarChartProps {
  data: Array<Record<string, number | string>>;
  xKey: string;
  series: TrendSeries[];
  /** Horizontal bars — better for long Arabic category labels. */
  layout?: "vertical" | "horizontal";
  valueFormatter?: (value: number) => string;
  emptyLabel?: string;
  className?: string;
  "data-testid"?: string;
}

/** ComparisonBarChart — month-over-month / branch-over-branch comparisons. */
export function ComparisonBarChart({
  data,
  xKey,
  series,
  layout = "vertical",
  valueFormatter = formatCompactAxis,
  emptyLabel,
  className,
  ...rest
}: ComparisonBarChartProps): JSX.Element {
  const palette = useChartPalette();
  const dir = useDirection();
  const rtl = dir === "rtl";
  const horizontal = layout === "horizontal";
  return (
    <ChartFrame hasData={data.length > 0} emptyLabel={emptyLabel} className={className} {...rest}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout={horizontal ? "vertical" : "horizontal"}
          margin={{ top: 8, right: 8, bottom: 0, left: 8 }}
        >
          <CartesianGrid stroke={palette.grid} strokeDasharray="4 4" vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis
                type="number"
                reversed={rtl}
                tickFormatter={valueFormatter}
                tick={{ fill: palette.axisLabel, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                type="category"
                dataKey={xKey}
                // rtl-exempt: Recharts axis placement — the flip IS the RTL handling (tested AR+EN).
                orientation={rtl ? "right" : "left"}
                width={120}
                tick={{ fill: palette.axisLabel, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
            </>
          ) : (
            <>
              <XAxis
                dataKey={xKey}
                reversed={rtl}
                tick={{ fill: palette.axisLabel, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                // rtl-exempt: Recharts axis placement — the flip IS the RTL handling (tested AR+EN).
                orientation={rtl ? "right" : "left"}
                tickFormatter={valueFormatter}
                tick={{ fill: palette.axisLabel, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                width={48}
              />
            </>
          )}
          <Tooltip
            cursor={{ fill: palette.grid, opacity: 0.3 }}
            content={
              <ChartTooltipContent
                valueFormatter={(value) => valueFormatter(Number(value))}
              />
            }
          />
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={palette.series[s.colorIndex ?? i] ?? palette.series[0]}
              radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}
              maxBarSize={32}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/* -------------------------------------------------- CategoryDonutChart */

export interface DonutSlice {
  label: string;
  value: number;
  colorIndex?: number;
}

export interface CategoryDonutChartProps {
  data: DonutSlice[];
  /** Center total caption (rendered inside the hole). */
  centerLabel?: string;
  valueFormatter?: (value: number) => string;
  emptyLabel?: string;
  className?: string;
  "data-testid"?: string;
}

/** CategoryDonutChart — distribution with a side legend (values + percents). */
export function CategoryDonutChart({
  data,
  centerLabel,
  valueFormatter = formatCompactAxis,
  emptyLabel,
  className,
  ...rest
}: CategoryDonutChartProps): JSX.Element {
  const palette = useChartPalette();
  const total = data.reduce((sum, slice) => sum + slice.value, 0);
  return (
    <ChartFrame hasData={data.length > 0} emptyLabel={emptyLabel} className={className} {...rest}>
      <div className="flex h-full flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <div className="relative h-44 w-44 shrink-0 self-center">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Tooltip
                content={
                  <ChartTooltipContent
                    valueFormatter={(value) => valueFormatter(Number(value))}
                  />
                }
              />
              <Pie
                data={data}
                dataKey="value"
                nameKey="label"
                innerRadius="62%"
                outerRadius="92%"
                paddingAngle={2}
                strokeWidth={0}
              >
                {data.map((slice, i) => (
                  <Cell
                    key={slice.label}
                    fill={palette.series[slice.colorIndex ?? i] ?? palette.series[0]}
                  />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          {centerLabel !== undefined && total > 0 && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs text-gray-600">{centerLabel}</span>
              <span dir="ltr" className="font-mono text-md font-semibold tabular-nums text-gray-900">
                {valueFormatter(total)}
              </span>
            </div>
          )}
        </div>
        <ul className="flex min-w-0 flex-1 flex-col gap-1.5">
          {data.map((slice, i) => {
            // eslint-disable-next-line no-restricted-properties -- display-percent geometry, not money math (ADR-0009).
            const percent = total > 0 ? Math.round((slice.value / total) * 100) : 0;
            return (
              <li key={slice.label} className="flex items-center gap-2 text-sm text-gray-700">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: palette.series[slice.colorIndex ?? i] ?? palette.series[0] }}
                />
                <span className="truncate">{slice.label}</span>
                <span dir="ltr" className="ms-auto shrink-0 font-mono text-xs tabular-nums text-gray-900">
                  {valueFormatter(slice.value)}
                </span>
                <span dir="ltr" className="w-10 shrink-0 text-end font-mono text-xs tabular-nums text-gray-500">
                  {percent}%
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </ChartFrame>
  );
}

/* ------------------------------------------------------------ Sparkline */

export interface SparklineProps {
  data: Array<Record<string, number | string>>;
  xKey: string;
  yKey: string;
  /** Positive/negative intent — drives the stroke (financial sign law). */
  tone?: "brand" | "positive" | "negative";
  className?: string;
  "data-testid"?: string;
}

/** Sparkline — the 80×28 KPI tile rider (no axes, no tooltip). */
export function Sparkline({ data, xKey, yKey, tone = "brand", className, ...rest }: SparklineProps): JSX.Element {
  const palette = useChartPalette();
  const stroke =
    tone === "positive" ? palette.positive : tone === "negative" ? palette.negative : palette.series[0];
  if (data.length === 0) return <span className={cn("hidden", className)} {...rest} />;
  return (
    <div className={cn("h-7 w-full", className)} {...rest}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <Line type="monotone" dataKey={yKey} stroke={stroke} strokeWidth={2} dot={false} />
          <XAxis dataKey={xKey} hide />
          <YAxis hide />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* -------------------------------------------------- CashflowComposed */

export interface CashflowComposedChartProps {
  data: Array<Record<string, number | string>>;
  xKey: string;
  /** Bar key — signed values (negative bars render red). */
  flowKey: string;
  flowLabel: string;
  /** Cumulative balance line key. */
  balanceKey: string;
  balanceLabel: string;
  valueFormatter?: (value: number) => string;
  emptyLabel?: string;
  className?: string;
  "data-testid"?: string;
}

/** CashflowComposedChart — signed flow bars + cumulative balance line. */
export function CashflowComposedChart({
  data,
  xKey,
  flowKey,
  flowLabel,
  balanceKey,
  balanceLabel,
  valueFormatter = formatCompactAxis,
  emptyLabel,
  className,
  ...rest
}: CashflowComposedChartProps): JSX.Element {
  const palette = useChartPalette();
  const dir = useDirection();
  const rtl = dir === "rtl";
  return (
    <ChartFrame hasData={data.length > 0} emptyLabel={emptyLabel} className={className} {...rest}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid stroke={palette.grid} strokeDasharray="4 4" vertical={false} />
          <XAxis
            dataKey={xKey}
            reversed={rtl}
            tick={{ fill: palette.axisLabel, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            // rtl-exempt: Recharts axis placement — the flip IS the RTL handling (tested AR+EN).
            orientation={rtl ? "right" : "left"}
            tickFormatter={valueFormatter}
            tick={{ fill: palette.axisLabel, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={48}
          />
          <Tooltip
            cursor={{ fill: palette.grid, opacity: 0.3 }}
            content={
              <ChartTooltipContent
                valueFormatter={(value) => valueFormatter(Number(value))}
              />
            }
          />
          <Bar dataKey={flowKey} name={flowLabel} radius={[4, 4, 0, 0]} maxBarSize={28}>
            {data.map((row, i) => (
              <Cell
                key={i}
                fill={
                  Number(row[flowKey]) < 0 ? palette.negative : palette.positive
                }
              />
            ))}
          </Bar>
          <Line
            type="monotone"
            dataKey={balanceKey}
            name={balanceLabel}
            stroke={palette.series[0]}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/* -------------------------------------------------------- MiniProgress */

export interface MiniProgressProps {
  /** 0..100+ — values above target pin at 100% of the bar. */
  actual: number;
  target: number;
  /** Value unit for the caption (e.g. "SAR" or "قطعة"). */
  unit?: string;
  valueFormatter?: (value: number) => string;
  className?: string;
  "data-testid"?: string;
}

/** MiniProgress — thin quota/target bar (actual vs target, never decorative). */
export function MiniProgress({
  actual,
  target,
  unit,
  valueFormatter = (value) => new Intl.NumberFormat("en").format(value),
  className,
  ...rest
}: MiniProgressProps): JSX.Element {
  const palette = useChartPalette();
  const ratio = target > 0 ? actual / target : 0;
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  const met = ratio >= 1;
  return (
    <div className={cn("flex flex-col gap-1.5", className)} {...rest}>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={Math.max(target, actual)}
        aria-valuenow={actual}
        className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken"
      >
        <div
          className="h-full rounded-full transition-[width] duration-200 ease-standard"
          style={{ width: `${pct}%`, backgroundColor: met ? palette.positive : palette.series[0] }}
        />
      </div>
      <p className="flex items-center gap-1 text-xs text-gray-600">
        <span dir="ltr" className="font-mono tabular-nums text-gray-900">{valueFormatter(actual)}</span>
        <span aria-hidden="true">/</span>
        <span dir="ltr" className="font-mono tabular-nums">{valueFormatter(target)}</span>
        {unit !== undefined && <span>{unit}</span>}
      </p>
    </div>
  );
}
