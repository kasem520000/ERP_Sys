import { z } from "zod";

import { bilingual, col, defineReport, drill, LOCALE, moneyCol, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04; REPORT_CATALOG's PHASE-053
 * row): `treasury.cash-flow-forecast` — one forecast document's own
 * daily buckets (the fold's own walk: inflow/outflow/net/cumulative —
 * the service's own arithmetic, zero parallel computation) + the
 * opening base + the discarded count, over the window asOf →
 * horizonEnd.
 *
 * Permission `treasury.forecasts.manage` (matrix §3.30 — the §12
 * module-register reuse rule — the same key the forecasts routes
 * ride).
 */

export const treasuryCashFlowForecastContract = defineReport({
  id: "treasury.cash-flow-forecast",
  version: 1,
  title: bilingual("توقع التدفق النقدي", "Cash-Flow Forecast"),
  category: "treasury",
  description: bilingual(
    "دلاء توقع واحد اليومية كما حسبتها الماكينة نفسها: الداخل والخارج والصافي والتراكمي لكل يوم بين تاريخ الأساس ونهاية الأفق، مع الرصيد الافتتاحي وعدد السطور المستبعدة",
    "One forecast's own daily buckets as the machinery computed them: per day the inflow, the outflow, the net and the cumulative between the as-of and the horizon end, with the opening base and the discarded line count",
  ),
  parameters: z.object({
    forecastId: z.string().min(1),
    locale: LOCALE,
  }),
  requiredPermission: "treasury.forecasts.manage",
  dataSources: [
    source(
      "treasury",
      "ForecastService.get (the W-59 assembly — the three feeds' own fold walked into daily buckets, the service's own arithmetic)",
      ["cash_flow_forecasts", "cash_flow_forecast_lines"],
      "طي المستند اليومي كما حسبته خدمة التوقع نفسها",
      "The document's daily fold as the forecast service itself computed it",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: ["bucketDate"],
    measures: [{ id: "netBase", kind: "sum" }],
    sorting: [{ by: "bucketDate", dir: "asc" }],
    zeroSuppression: "none",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 60, invalidationEvents: ["forecast.finalized"] },
  assertions: [],
  drillTargets: [
    drill("documentId", "/treasury/forecasts", "توقعات التدفق", "Cash-flow forecasts", "treasury.forecasts.manage"),
  ],
  run: async (_ctx, params) => {
    const { forecasts } = reportingServices();
    const view = await forecasts.get(params.forecastId!);
    return {
      columns: [
        col("bucketDate", "اليوم", "Bucket date", "date"),
        moneyCol("inflowBase", "داخل", "Inflow"),
        moneyCol("outflowBase", "خارج", "Outflow"),
        moneyCol("netBase", "الصافي", "Net"),
        moneyCol("cumulativeBase", "التراكمي", "Cumulative"),
      ],
      groups: [],
      rows: view.buckets.map((bucket) => ({
        key: bucket.bucketDate,
        values: {
          bucketDate: bucket.bucketDate,
          inflowBase: bucket.inflowBase,
          outflowBase: bucket.outflowBase,
          netBase: bucket.netBase,
          cumulativeBase: bucket.cumulativeBase,
        },
      })),
      totals: [
        { id: "openingBase", kind: "sum", label: bilingual("الرصيد الافتتاحي", "Opening balance"), amount: view.openingBase },
        { id: "discarded", kind: "sum", label: bilingual("سطور مستبعدة", "discarded lines"), amount: String(view.discarded) },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          `المستند ${view.document.name} (${view.document.status}) — الأساس ${view.document.asOf} حتى ${view.document.horizonEnd} بالعملة ${view.document.baseCurrency}`,
          `Document ${view.document.name} (${view.document.status}) — as-of ${view.document.asOf} through ${view.document.horizonEnd} in ${view.document.baseCurrency}`,
        ),
      ],
    };
  },
});
