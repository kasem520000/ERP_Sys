/**
 * Chart stories (UI-REDESIGN Phase 5): every chart with realistic quarterly
 * SAR figures, in both directions and both modes (the visual harness drives
 * the locale/dark globals). The AnalyticsDashboard story is the reference
 * composition for every analytics screen.
 */
import type { Meta, StoryFn } from "@storybook/react-vite";

import {
  Card,
  CardContent,
  CardHeader,
  KpiStatCard,
  Sparkline,
  TrendLineChart,
  ComparisonBarChart,
  CategoryDonutChart,
  CashflowComposedChart,
  MiniProgress,
} from "../index";

const meta: Meta = {
  title: "Charts",
  parameters: { layout: "padded" },
};
export default meta;

const quarterSales = [
  { q: "Q1 25", sales: 820_000, collections: 745_000 },
  { q: "Q2 25", sales: 965_000, collections: 910_000 },
  { q: "Q3 25", sales: 1_120_000, collections: 1_040_000 },
  { q: "Q4 25", sales: 1_284_500, collections: 1_198_000 },
  { q: "Q1 26", sales: 1_412_000, collections: 1_355_000 },
  { q: "Q2 26", sales: 1_508_000, collections: 1_462_000 },
];

const branchSales = [
  { branch: "الفرع الرئيسي", sales: 1_284_500, returns: 84_200 },
  { branch: "فرع جدة", sales: 862_300, returns: 51_400 },
  { branch: "فرع الرياض", sales: 748_900, returns: 39_800 },
  { branch: "فرع الدمام", sales: 421_600, returns: 22_100 },
];

const salesByCategory = [
  { label: "تجزئة", value: 512_400 },
  { label: "جملة", value: 388_100 },
  { label: "عقود", value: 246_700 },
  { label: "خدمات", value: 98_300 },
];

const cashflow = [
  { m: "يناير", flow: 182_000, balance: 182_000 },
  { m: "فبراير", flow: -64_500, balance: 117_500 },
  { m: "مارس", flow: 241_800, balance: 359_300 },
  { m: "أبريل", flow: 96_400, balance: 455_700 },
  { m: "مايو", flow: -118_200, balance: 337_500 },
  { m: "يونيو", flow: 204_600, balance: 542_100 },
];

const spark = quarterSales.map((row) => ({ q: row.q, v: row.sales }));

export const TrendLine: StoryFn = () => (
  <div className="flex flex-col gap-2">
    <h2 className="text-base font-semibold text-gray-900">المبيعات والتحصيلات — 6 أرباع</h2>
    <TrendLineChart
      data={quarterSales}
      xKey="q"
      series={[
        { key: "sales", label: "المبيعات" },
        { key: "collections", label: "التحصيلات", colorIndex: 1 },
      ]}
    />
  </div>
);

export const ComparisonBars: StoryFn = () => (
  <div className="flex flex-col gap-4">
    <ComparisonBarChart
      data={branchSales}
      xKey="branch"
      series={[
        { key: "sales", label: "المبيعات" },
        { key: "returns", label: "المرتجعات", colorIndex: 2 },
      ]}
    />
    <ComparisonBarChart
      layout="horizontal"
      data={branchSales}
      xKey="branch"
      series={[{ key: "sales", label: "المبيعات" }]}
    />
  </div>
);

export const CategoryDonut: StoryFn = () => (
  <CategoryDonutChart data={salesByCategory} centerLabel="الإجمالي" />
);

export const Cashflow: StoryFn = () => (
  <CashflowComposedChart
    data={cashflow}
    xKey="m"
    flowKey="flow"
    flowLabel="صافي التدفق"
    balanceKey="balance"
    balanceLabel="الرصيد التراكمي"
  />
);

export const Sparklines: StoryFn = () => (
  <div className="grid gap-3 sm:grid-cols-3">
    <div className="rounded-xl border-subtle bg-surface-card p-3 shadow-e2">
      <p className="mb-1 text-xs text-gray-600">مبيعات (محايد)</p>
      <Sparkline data={spark} xKey="q" yKey="v" />
    </div>
    <div className="rounded-xl border-subtle bg-surface-card p-3 shadow-e2">
      <p className="mb-1 text-xs text-gray-600">تحصيلات (موجب)</p>
      <Sparkline data={spark} xKey="q" yKey="v" tone="positive" />
    </div>
    <div className="rounded-xl border-subtle bg-surface-card p-3 shadow-e2">
      <p className="mb-1 text-xs text-gray-600">فروقات (سالب)</p>
      <Sparkline data={spark} xKey="q" yKey="v" tone="negative" />
    </div>
  </div>
);

export const EmptyCharts: StoryFn = () => (
  <div className="grid gap-4 md:grid-cols-2">
    <TrendLineChart data={[]} xKey="q" series={[{ key: "sales", label: "المبيعات" }]} />
    <CategoryDonutChart data={[]} />
  </div>
);

export const AnalyticsDashboard: StoryFn = () => (
  <div className="flex flex-col gap-6">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiStatCard
        label="صافي المبيعات"
        value="1,284,500"
        delta="+14.5%"
        trend="up"
        caption="مقارنة بالربع السابق"
        icon="trending-up"
        sparkline={<Sparkline data={spark} xKey="q" yKey="v" />}
      />
      <KpiStatCard
        label="التحصيلات"
        value="1,198,000"
        delta="+9.2%"
        trend="up"
        caption="مقارنة بالربع السابق"
        icon="banknote"
        sparkline={<Sparkline data={spark} xKey="q" yKey="v" tone="positive" />}
      />
      <KpiStatCard
        label="مستحقات متأخرة"
        value="86,500"
        delta="-3.1%"
        trend="down"
        caption="مقارنة بالربع السابق"
        icon="clock"
        sparkline={<Sparkline data={spark} xKey="q" yKey="v" tone="negative" />}
      />
      <KpiStatCard label="عدد الفواتير" value="2,418" delta="0.0%" trend="flat" caption="مقارنة بالربع السابق" icon="receipt" />
    </div>
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <CardHeader title="المبيعات مقابل التحصيلات" description="ستة أرباع — بالريال" />
        <CardContent>
          <TrendLineChart
            data={quarterSales}
            xKey="q"
            series={[
              { key: "sales", label: "المبيعات" },
              { key: "collections", label: "التحصيلات", colorIndex: 1 },
            ]}
          />
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader title="المبيعات حسب الفئة" />
        <CardContent>
          <CategoryDonutChart data={salesByCategory} centerLabel="الإجمالي" />
        </CardContent>
      </Card>
    </div>
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <CardHeader title="التدفق النقدي" description="أعمدة = صافي التدفق · خط = الرصيد التراكمي" />
        <CardContent>
          <CashflowComposedChart
            data={cashflow}
            xKey="m"
            flowKey="flow"
            flowLabel="صافي التدفق"
            balanceKey="balance"
            balanceLabel="الرصيد التراكمي"
          />
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader title="مبيعات الفروع" />
        <CardContent className="gap-6">
          <ComparisonBarChart
            layout="horizontal"
            data={branchSales}
            xKey="branch"
            series={[{ key: "sales", label: "المبيعات" }]}
          />
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-gray-600">هدف الربع الحالي</p>
            <MiniProgress actual={1_284_500} target={1_500_000} unit="SAR" />
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
);
