/**
 * Charts layer (UI-REDESIGN P5) — six token-driven chart components
 * (DESIGN_TOKENS §4b palette, fixed series order). Props-only data; the app
 * imports from @erp/ui, never recharts directly (the boundary rule).
 */
export { TrendLineChart, type TrendLineChartProps, type TrendSeries } from "./trend-line-chart";
export { ComparisonBarChart, type ComparisonBarChartProps, type ComparisonSeries } from "./comparison-bar-chart";
export { CategoryDonutChart, type CategoryDonutChartProps, type DonutSlice } from "./category-donut-chart";
export { Sparkline, type SparklineProps } from "./sparkline";
export { CashflowComposedChart, type CashflowComposedChartProps, type CashflowPoint } from "./cashflow-composed-chart";
export { MiniProgress, type MiniProgressProps } from "./mini-progress";
export { ChartFrame, ChartTooltip, LegendLine, formatCompact, useChartSurface } from "./chart-theme";
