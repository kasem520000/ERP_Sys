/**
 * Charts stories (UI-REDESIGN P5) — realistic quarterly SAR figures in AR
 * (default) — the Playwright harness iterates AR+EN × light+dark × both
 * densities (VISUAL_TESTING §harness; same as the catalog stories).
 */
import type { Meta, StoryFn } from "@storybook/react-vite";
import {
  CategoryDonutChart,
  CashflowComposedChart,
  ComparisonBarChart,
  KpiStatCard,
  MiniProgress,
  Sparkline,
  TrendLineChart,
  Card,
  CardHeader,
  CardContent,
} from "../index";

const meta: Meta = {
  title: "Charts",
  parameters: { layout: "padded" },
};
export default meta;

const QUARTERS = ["Q1", "Q2", "Q3", "Q4"];
const REVENUE = [420, 505, 470, 610];
const MOVING_AVERAGE = [440, 465, 495, 528];

export const Trend: StoryFn = () => (
  <div className="grid max-w-4xl grid-cols-1 gap-4 lg:grid-cols-2">
    <Card padded={false}>
      <div className="p-4">
        <CardHeader title="المبيعات مقابل التحصيلات / Sales vs collections" description="ربع سنوي 2026 — ريال سعودي" />
        <CardContent>
          <TrendLineChart
            series={[
              {
                label: "المبيعات / Sales",
                points: [
                  { x: "الربع الأول", y: 1_180_000 },
                  { x: "الربع الثاني", y: 1_420_000 },
                  { x: "الربع الثالث", y: 1_260_000 },
                  { x: "الربع الرابع", y: 1_610_000 },
                ],
              },
              {
                label: "التحصيلات / Collections",
                points: [
                  { x: "الربع الأول", y: 980_000 },
                  { x: "الربع الثاني", y: 1_310_000 },
                  { x: "الربع الثالث", y: 1_190_000 },
                  { x: "الربع الرابع", y: 1_480_000 },
                ],
              },
            ]}
          />
        </CardContent>
      </div>
    </Card>
    <Card padded={false}>
      <div className="p-4">
        <CardHeader title="منطقة + متوسط متحرك / Area + moving average" description="نمو الإيرادات" />
        <CardContent>
          <TrendLineChart
            area
            series={[
              {
                label: "الإيراد / Revenue",
                points: REVENUE.map((y, i) => ({ x: QUARTERS[i] ?? `Q${i + 1}`, y: y * 1000 })),
              },
            ]}
            movingAverage={{
              label: "المتوسط / MA",
              points: MOVING_AVERAGE.map((y, i) => ({ x: QUARTERS[i] ?? `Q${i + 1}`, y: y * 1000 })),
            }}
          />
        </CardContent>
      </div>
    </Card>
  </div>
);

export const ComparisonBars: StoryFn = () => (
  <div className="grid max-w-4xl grid-cols-1 gap-4 lg:grid-cols-2">
    <ComparisonBarChart
      series={[
        {
          label: "2025",
          points: [
            { x: "الرياض", y: 1_240_000 },
            { x: "جدة", y: 890_000 },
            { x: "الدمام", y: 640_000 },
            { x: "أبها", y: 310_000 },
          ],
        },
        {
          label: "2026",
          points: [
            { x: "الرياض", y: 1_480_000 },
            { x: "جدة", y: 1_020_000 },
            { x: "الدمام", y: 705_000 },
            { x: "أبها", y: 390_000 },
          ],
        },
      ]}
    />
    <ComparisonBarChart
      horizontal
      series={[
        {
          label: "المبيعات / Sales",
          points: [
            { x: "أجهزة ومعدات صناعية", y: 940_000 },
            { x: "مواد بناء", y: 720_000 },
            { x: "مستلزمات مكتبية", y: 260_000 },
            { x: "قطع غيار", y: 415_000 },
          ],
        },
      ]}
    />
  </div>
);

export const Donut: StoryFn = () => (
  <div className="max-w-2xl">
    <CategoryDonutChart
      centerLabel="إجمالي المبيعات"
      slices={[
        { label: "أجهزة ومعدات", value: 940_000 },
        { label: "مواد بناء", value: 720_000 },
        { label: "قطع غيار", value: 415_000 },
        { label: "مستلزمات مكتبية", value: 260_000 },
        { label: "أخرى", value: 120_000 },
      ]}
    />
  </div>
);

export const Cashflow: StoryFn = () => (
  <div className="max-w-3xl">
    <CashflowComposedChart
      labels={{ flow: "صافي التدفق / Net flow", cumulative: "الرصيد التراكمي / Cumulative" }}
      points={[
        { x: "يناير", flow: 182_000, cumulative: 182_000 },
        { x: "فبراير", flow: -40_000, cumulative: 142_000 },
        { x: "مارس", flow: 96_000, cumulative: 238_000 },
        { x: "أبريل", flow: -75_000, cumulative: 163_000 },
        { x: "مايو", flow: 210_000, cumulative: 373_000 },
        { x: "يونيو", flow: 128_000, cumulative: 501_000 },
      ]}
    />
  </div>
);

export const SparklinesAndProgress: StoryFn = () => (
  <div className="grid max-w-4xl grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
    <KpiStatCard
      label="المبيعات / Sales"
      value="1,610,000"
      unit="SAR"
      delta={12.4}
      sparkline={<Sparkline tone="positive" values={[3, 4, 3.6, 5, 4.8, 6]} />}
    />
    <KpiStatCard
      label="المصروفات / Expenses"
      value="312,040"
      unit="SAR"
      delta={-4.2}
      invertDelta
      sparkline={<Sparkline tone="negative" values={[5, 4.6, 4.8, 4.1, 3.9, 3.7]} />}
    />
    <Card>
      <p className="text-xs font-medium text-gray-600">هدف الحصة / Quota target</p>
      <div className="mt-3 flex flex-col gap-3">
        <MiniProgress label="الرياض" value={1_480_000} target={1_500_000} />
        <MiniProgress label="جدة" value={1_020_000} target={900_000} />
        <MiniProgress label="الدمام" value={705_000} target={600_000} />
      </div>
    </Card>
    <Card>
      <p className="text-xs font-medium text-gray-600">Sparkline محايد / Neutral</p>
      <div className="mt-4">
        <Sparkline values={[2, 2.4, 2.2, 2.8, 2.6, 3]} />
      </div>
    </Card>
  </div>
);

export const EmptyStates: StoryFn = () => (
  <div className="grid max-w-3xl grid-cols-1 gap-4 lg:grid-cols-2">
    <TrendLineChart series={[]} />
    <CategoryDonutChart slices={[{ label: "بند واحد", value: 100 }]} />
  </div>
);

export const AnalyticsDashboard: StoryFn = () => (
  <div className="flex max-w-6xl flex-col gap-4">
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
      <KpiStatCard label="إجمالي المبيعات" value="4,470,000" unit="SAR" delta={12.4} comparisonLabel="مقارنة بالعام الماضي" sparkline={<Sparkline tone="positive" values={[1.1, 1.3, 1.2, 1.5, 1.4, 1.7]} />} />
      <KpiStatCard label="التحصيلات" value="3,960,000" unit="SAR" delta={8.1} comparisonLabel="مقارنة بالعام الماضي" sparkline={<Sparkline tone="positive" values={[0.9, 1.0, 1.15, 1.1, 1.3, 1.45]} />} />
      <KpiStatCard label="المصروفات" value="1,240,000" unit="SAR" delta={-4.2} invertDelta comparisonLabel="انخفاض يُحسب تحسيناً" sparkline={<Sparkline tone="positive" values={[1.2, 1.15, 1.1, 1.05, 1.0, 0.95]} />} />
      <KpiStatCard label="صافي الربح" value="890,500" unit="SAR" delta={0} comparisonLabel="بلا تغيير" />
    </div>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card padded={false}>
        <div className="p-4">
          <CardHeader title="الاتجاه الربعي / Quarterly trend" description="مبيعات وتحصيلات 2026" />
          <CardContent>
            <TrendLineChart
              series={[
                { label: "المبيعات", points: [
                  { x: "الربع الأول", y: 1_180_000 }, { x: "الربع الثاني", y: 1_420_000 },
                  { x: "الربع الثالث", y: 1_260_000 }, { x: "الربع الرابع", y: 1_610_000 },
                ] },
                { label: "التحصيلات", points: [
                  { x: "الربع الأول", y: 980_000 }, { x: "الربع الثاني", y: 1_310_000 },
                  { x: "الربع الثالث", y: 1_190_000 }, { x: "الربع الرابع", y: 1_480_000 },
                ] },
              ]}
            />
          </CardContent>
        </div>
      </Card>
      <Card padded={false}>
        <div className="p-4">
          <CardHeader title="التدفق النقدي / Cashflow" description="صافي التدفق والرصيد التراكمي" />
          <CardContent>
            <CashflowComposedChart
              labels={{ flow: "صافي التدفق", cumulative: "الرصيد التراكمي" }}
              points={[
                { x: "يناير", flow: 182_000, cumulative: 182_000 },
                { x: "فبراير", flow: -40_000, cumulative: 142_000 },
                { x: "مارس", flow: 96_000, cumulative: 238_000 },
                { x: "أبريل", flow: -75_000, cumulative: 163_000 },
                { x: "مايو", flow: 210_000, cumulative: 373_000 },
                { x: "يونيو", flow: 128_000, cumulative: 501_000 },
              ]}
            />
          </CardContent>
        </div>
      </Card>
    </div>
  </div>
);
