import { z } from "zod";

import { LOCALE, assertDecl, bilingual, col, defineReport, moneyCol, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-060 (W-185 — T-12 · REPORT_CATALOG §3 addition): the
 * `sales.pipeline-forecast` contract — the sales forecasting register:
 * the per-period `sales_forecasts` snapshots (the append-only rows the
 * snapshot act freezes: the weighted pipeline + the history baseline +
 * the open count) with **the INV-043 consistency tie as its
 * block-on-fail assertion**: the LIVE weighted total (the pipeline
 * store's flat fold — the ONE shared derivation every surface reads)
 * equals the by-stage fold of the SAME rows to the decimal — a drifted
 * register blocks its own export (the REPORT_RECONCILIATION law).
 */

const YEAR = z.coerce.number().int().min(2000).max(2100);

export const salesPipelineForecastContract = defineReport({
  id: "sales.pipeline-forecast",
  version: 1,
  title: bilingual("سجل توقعات المبيعات", "Sales Pipeline Forecast"),
  category: "sales",
  description: bilingual(
    "لقطات توقع المبيعات لكل فترة: خط الأنابيب المرجّح وخط الأساس التاريخي وعدد الفرص المفتوحة — القيمة الحية تطابق طيّ المراحل إلى الخانة العشرية (INV-043)",
    "The per-period sales-forecast snapshots: the weighted pipeline, the history baseline and the open count — the live value tied to the by-stage fold to the decimal (INV-043)",
  ),
  parameters: z.object({
    /** The snapshot window (the register's own period axis — year columns). */
    yearFrom: YEAR,
    yearTo: YEAR,
    locale: LOCALE,
  }),
  requiredPermission: "sales.forecasts",
  dataSources: [
    source(
      "sales",
      "pipelineForecastQueries.snapshotRegister",
      ["sales_forecasts", "opportunities", "sales_pipeline_stages", "sales_invoices"],
      "سجل اللقطات مع فرص البيع والفواتير (خط الأساس)",
      "The snapshot register joined with the opportunities, the stage ladder, and the invoiced baseline reads",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "both",
  aggregation: {
    groupBy: [],
    measures: [{ id: "weightedValue", kind: "sum" }],
    sorting: [{ by: "periodYear", dir: "desc" }, { by: "periodMonth", dir: "desc" }],
    zeroSuppression: "none",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: {
    semantics: "current",
    cacheTtlSeconds: 60,
    invalidationEvents: ["sales.forecast.snapshotted", "crm.opportunity.created", "crm.opportunity.stage_moved"],
  },
  assertions: [
    assertDecl(
      "pipeline-forecast-inv043-consistency",
      "The LIVE weighted pipeline total (the shared derivation's flat fold) equals the by-stage fold of the same rows to the decimal (invariant INV-043 — the identical number on every surface)",
      "القيمة المرجحة الحية تطابق طيّ المراحل للصفوف نفسها إلى الخانة العشرية (القاعدة INV-043)",
      "The live weighted total does not tie to the by-stage fold — the register drifted from its derivation",
      "INV-043",
    ),
  ],
  run: async (_ctx, params) => {
    const { pipelineForecastQueries } = reportingServices();
    // The zod schema above already validated the shapes before run() sees
    // them (the reportParams index-signature class — the kit's own law).
    const yearFrom = params.yearFrom as number;
    const yearTo = params.yearTo as number;
    const summary = await pipelineForecastQueries.snapshotRegister({ yearFrom, yearTo });
    // The INV-043 tie — the register's 4-dp value comparison (the queries
    // service's own Decimal-exact fold; the display renders both sides).
    const tied = summary.inv043Tied;
    return {
      columns: [
        col("periodYear", "السنة", "Year", "date"),
        col("periodMonth", "الشهر", "Month", "date"),
        moneyCol("weightedValue", "القيمة المرجحة", "Weighted value"),
        moneyCol("baselineValue", "خط الأساس", "History baseline"),
        col("opportunityCount", "الفرص المفتوحة", "Open opportunities"),
        col("snapshotAt", "وقت اللقطة", "Snapshot at", "date"),
        col("note", "ملاحظة", "Note"),
      ],
      groups: [],
      rows: summary.rows.map((row) => ({
        key: row.snapshotId,
        group: "",
        values: {
          periodYear: row.periodYear,
          periodMonth: row.periodMonth ?? "—",
          weightedValue: row.weightedValue,
          baselineValue: row.baselineValue,
          opportunityCount: row.opportunityCount,
          snapshotAt: row.snapshotAt,
          note: row.note ?? "—",
        },
      })),
      totals: [
        {
          id: "pipeline-live-weighted",
          label: bilingual("المرجّح الحي (القنوات المفتوحة)", "Live weighted (open pipeline)"),
          amount: summary.liveWeighted,
          kind: "sum",
        },
        {
          id: "pipeline-live-baseline",
          label: bilingual(
            "خط الأساس الحي (أشهر مغلقة: من {from} إلى {to})",
            `Live baseline (closed months ${summary.baselineFrom}..${summary.baselineTo})`,
          ),
          amount: summary.liveBaseline,
          kind: "sum",
        },
        {
          id: "pipeline-bystage-fold",
          label: bilingual("طيّ المراحل (INV-043)", "By-stage fold (INV-043)"),
          amount: summary.byStageFold,
          kind: "check",
        },
      ],
      assertionResults: [
        {
          id: "pipeline-forecast-inv043-consistency",
          status: tied ? ("PASS" as const) : ("FAIL" as const),
          detail: bilingual(
            tied
              ? `المرجّح الحي ${summary.liveWeighted} = طيّ المراحل ${summary.byStageFold}`
              : `المرجّح الحي ${summary.liveWeighted} ≠ طيّ المراحل ${summary.byStageFold}`,
            tied
              ? `live weighted ${summary.liveWeighted} = by-stage fold ${summary.byStageFold}`
              : `live weighted ${summary.liveWeighted} ≠ by-stage fold ${summary.byStageFold}`,
          ),
        },
      ],
    };
  },
});
