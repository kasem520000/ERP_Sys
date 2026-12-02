import { z } from "zod";

import { bilingual, col, defineReport, drill, ISO_DATE, LOCALE, moneyCol, qtyCol, source } from "../kit";
import { dimensionAnalysis } from "./depth-queries";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04; REPORT_CATALOG's PHASE-053
 * row): `accounting.dimension-analysis` — the dimension engine's own
 * stamping on journal_lines folded per registered value: per ACTIVE or
 * INACTIVE definition, the stamped lines' count + base Σ computed
 * INSIDE the SQL (the HOT slots through the dedicated uuid columns;
 * the BAG definitions through the jsonb bag at the definition's own
 * code) — the INV-038 stamping surface's own analysis read.
 *
 * Permission `accounting.journal_entries.view` (the §12 reuse rule).
 */

export const accountingDimensionAnalysisContract = defineReport({
  id: "accounting.dimension-analysis",
  version: 1,
  title: bilingual("تحليل الأبعاد", "Dimension Analysis"),
  category: "financial",
  description: bilingual(
    "تحليل ختم الأبعاد على سطور اليومية: لكل تعريف والقيمة المسجلة عدد السطور ومجموع الأساس — محسوبان داخل الاستعلام نفسه عبر أعمدة الخانات الساخنة أو حقيبة JSONB، بلا أي إعادة حساب",
    "The dimension stamping analysis on journal lines: per definition and registered value the line count and the base total — computed inside the SQL itself through the hot-slot columns or the jsonb bag, zero parallel computation",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    locale: LOCALE,
  }),
  requiredPermission: "accounting.journal_entries.view",
  dataSources: [
    source(
      "accounting",
      "dimensionAnalysis (the dimension engine's own stamping on journal_lines folded per registered value — the count + the base Σ inside the SQL)",
      ["journal_lines", "journal_entries", "analytic_dimension_definitions"],
      "طي ختم الأبعاد على سطور اليومية لكل قيمة مسجلة",
      "The dimension stamping fold on journal lines per registered value",
    ),
  ],
  scopeRules: { dateRange: "required", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: ["dimensionCode", "valueCode"],
    measures: [
      { id: "lineCount", kind: "count" },
      { id: "baseTotal", kind: "sum" },
    ],
    sorting: [{ by: "dimensionCode", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: true },
  freshness: { semantics: "current", cacheTtlSeconds: 300, invalidationEvents: ["journal.posted"] },
  assertions: [],
  drillTargets: [
    drill("valueCode", "/accounting/dimensions", "الأبعاد التحليلية", "Analytic dimensions", "accounting.dimensions.manage"),
  ],
  run: async (_ctx, params) => {
    const rows = await dimensionAnalysis({ from: params.dateFrom!, to: params.dateTo! });
    return {
      columns: [
        col("dimensionCode", "البُعد", "Dimension"),
        col("slot", "الخانة", "Slot", "status"),
        col("valueCode", "القيمة", "Value"),
        col("valueName", "الاسم", "Name"),
        qtyCol("lineCount", "السطور", "Lines"),
        moneyCol("baseTotal", "مجموع الأساس", "Base total"),
      ],
      groups: [],
      rows: rows.map((row, index) => ({
        key: `${row.dimensionCode}:${row.valueCode}:${index}`,
        values: {
          dimensionCode: row.dimensionCode,
          slot: row.slot,
          valueCode: row.valueCode,
          valueName: row.valueName,
          lineCount: String(row.lineCount),
          baseTotal: row.baseTotal,
        },
      })),
      totals: [
        { id: "rows", kind: "sum", label: bilingual("قيم مصمية", "stamped values"), amount: String(rows.length) },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "قيم خانة الموظف معرّفات موظفين (سجل الموظفين مصدر القيم)؛ التعريفات المعطلة تحلّل أيضاً — ختمها التاريخي باقٍ",
          "The EMPLOYEE slot's values are employee ids (the employees registry is the value source); INACTIVE definitions analyze too — their historical stamps remain",
        ),
      ],
    };
  },
});
