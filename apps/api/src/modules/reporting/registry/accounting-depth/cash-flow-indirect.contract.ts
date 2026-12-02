import { z } from "zod";

import { assertDecl, bilingual, col, defineReport, drill, ISO_DATE, LOCALE, moneyCol, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04; REPORT_CATALOG's PHASE-053
 * row): `accounting.cash-flow-indirect` — the indirect-method
 * cash-flow statement through the W-55 machinery over the same
 * dimension slice (net income ± the working-capital deltas ± the
 * identified adjustments), tied to the segment's own cash Δ (INV-019):
 * the footer carries the computed change vs the actual cash delta and
 * the difference as a BLOCK-ON-FAIL assertion — the engine's own tie,
 * never a client-side re-check.
 *
 * Permission `accounting.journal_entries.view` (the §12 reuse rule).
 */

const INV019_TIE = assertDecl(
  "cashflow-inv019-tie",
  "The computed net change ties to the actual cash delta (INV-019) — the difference line is zero",
  "التغير المحسوب لا يطابق التغير الفعلي في النقدية (INV-019)",
  "The computed net change does not tie to the actual cash delta (INV-019)",
);

export const accountingCashFlowIndirectContract = defineReport({
  id: "accounting.cash-flow-indirect",
  version: 1,
  title: bilingual("التدفقات النقدية (غير مباشرة)", "Cash Flow (Indirect)"),
  category: "financial",
  description: bilingual(
    "قائمة التدفقات النقدية بالطريقة غير المباشرة عبر ماكينة القطاعات: صافي الربح ± تعديلات التشغيل والاستثمار والتمويل وأخرى، مربوطة بتغير النقدية الفعلي (INV-019) بربط حاجز للتصدير عند الفرق — الأرقام كلمات الماكينة نفسها",
    "The indirect-method cash-flow statement through the segment machinery: net income ± the operating/investing/financing/other adjustments, tied to the actual cash delta (INV-019) with a block-on-fail tie — every figure the machinery's own words",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    dimensionCode: z.string().min(1).max(40).optional(),
    valueId: z.string().min(1).max(64).optional(),
    book: z.enum(["IFRS", "ZAKAT"]).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "accounting.journal_entries.view",
  dataSources: [
    source(
      "accounting",
      "SegmentStatementsService.cashFlow (the W-55 machinery — the indirect method over the dimension slice, the INV-019 tie the engine computes)",
      ["journal_lines", "journal_entries", "accounts"],
      "ماكينة التدفقات غير المباشرة عبر شريحة البُعد",
      "The indirect-method machinery over the dimension slice",
    ),
  ],
  scopeRules: { dateRange: "required", asOf: "optional", branches: "fixed-all" },
  aggregation: {
    groupBy: ["section"],
    measures: [{ id: "delta", kind: "sum" }],
    sorting: [{ by: "section", dir: "asc" }],
    zeroSuppression: "none",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: true },
  freshness: { semantics: "as-of", cacheTtlSeconds: 60, invalidationEvents: ["journal.posted"] },
  assertions: [INV019_TIE],
  drillTargets: [
    drill("accountId", "/accounting/gl", "دفتر الأستاذ", "General ledger", "accounting.journal_entries.view"),
  ],
  run: async (_ctx, params) => {
    const { segmentStatements } = reportingServices();
    const hasSegment = params.dimensionCode !== undefined && params.valueId !== undefined;
    const statement = await segmentStatements.cashFlow({
      fromDate: params.dateFrom!,
      toDate: params.dateTo!,
      ...(hasSegment
        ? { dimensionCode: params.dimensionCode, valueId: params.valueId }
        : {}),
      ...(params.book !== undefined ? { book: params.book } : {}),
    });
    const section = (label: string, lines: typeof statement.operatingAdjustments) =>
      lines.map((row) => ({
        key: `${label}:${row.accountId}`,
        values: {
          section: label,
          code: row.code,
          name: row.name,
          nameAr: row.nameAr,
          delta: row.delta,
        },
      }));
    const tied =
      statement.totals.difference === "0.0000" || statement.totals.difference === "0";
    return {
      columns: [
        col("section", "القسم", "Section"),
        col("code", "الرمز", "Code"),
        col("name", "الحساب", "Account"),
        moneyCol("delta", "التغير", "Delta"),
      ],
      groups: [],
      rows: [
        ...section("operating", statement.operatingAdjustments),
        ...section("investing", statement.investingAdjustments),
        ...section("financing", statement.financingAdjustments),
        ...section("other", statement.otherAdjustments),
      ],
      totals: [
        { id: "netIncome", kind: "sum", label: bilingual("صافي الربح", "Net income"), amount: statement.totals.netIncome },
        { id: "computedChange", kind: "sum", label: bilingual("التغير المحسوب", "Computed change"), amount: statement.totals.computedChange },
        { id: "actualCashDelta", kind: "sum", label: bilingual("التغير الفعلي للنقد", "Actual cash delta"), amount: statement.totals.actualCashDelta },
      ],
      assertionResults: [
        {
          id: "cashflow-inv019-tie",
          status: tied ? "PASS" : "FAIL",
          detail: tied
            ? undefined
            : bilingual(
                `الفرق: ${statement.totals.difference}`,
                `Difference: ${statement.totals.difference}`,
              ),
        },
      ],
      notes: [
        bilingual(
          "الفرق بين التغير المحسوب والفعلي يحسبه المحرك نفسه ويربط بربط INV-019 الحاجز للتصدير",
          "The computed-vs-actual difference is the engine's own figure, carried as the INV-019 block-on-fail tie",
        ),
      ],
    };
  },
});
