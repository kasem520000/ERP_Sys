import { z } from "zod";

import { bilingual, col, defineReport, drill, ISO_DATE, LOCALE, moneyCol, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04; REPORT_CATALOG's PHASE-053
 * row): `accounting.segment-pnl` — the segment (or consolidated)
 * income statement through the W-55 segment machinery VERBATIM: the
 * dimension engine's own windows sliced to the segment's stamped lines
 * (dimensionCode+valueId absent = the consolidated book — the picker's
 * own "all" choice), optionally over the W-58 dual-book clause
 * (book absent = IFRS, the ruling (د): the NULL tag IS the IFRS
 * pillar). Every figure the statement machinery's own words — zero
 * parallel computation.
 *
 * Permission `accounting.journal_entries.view` (matrix §3.1; the §12
 * module-register reuse rule — the same key the statements routes
 * ride).
 */

export const accountingSegmentPnlContract = defineReport({
  id: "accounting.segment-pnl",
  version: 1,
  title: bilingual("قائمة الدخل بالقطاع", "Segment P&L"),
  category: "financial",
  description: bilingual(
    "قائمة الدخل للقطاع (أو المجمّع عند غياب البند) عبر ماكينة القطاعات نفسها: الإيرادات وتكلفة المبيعات والمصروفات بمجموعاتها — الأرقام كلمات ماكينة القوائم نفسها بلا أي إعادة حساب، مع خيار الكتاب (IFRS الافتراضي أو ZAKAT)",
    "The segment (or consolidated) income statement through the segment machinery itself: revenue, cost of sales and expenses with their totals — every figure the statement machinery's own words, zero parallel computation, with the optional book clause (IFRS the default, ZAKAT the alternate)",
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
      "SegmentStatementsService.incomeStatement (the W-55 machinery — the dimension engine's own windows sliced to the segment's stamped lines; the optional BookClause the W-58 dual-book layer)",
      ["journal_lines", "journal_entries", "accounts", "analytic_dimension_definitions"],
      "ماكينة قوائم القطاعات عبر نوافذ محرك الأبعاد",
      "The segment statements machinery over the dimension engine's own windows",
    ),
  ],
  scopeRules: { dateRange: "required", asOf: "optional", branches: "fixed-all" },
  aggregation: {
    groupBy: ["section"],
    measures: [
      { id: "presented", kind: "sum" },
      { id: "ytd", kind: "sum" },
    ],
    sorting: [{ by: "section", dir: "asc" }],
    zeroSuppression: "none",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: true },
  freshness: { semantics: "as-of", cacheTtlSeconds: 60, invalidationEvents: ["journal.posted"] },
  assertions: [],
  drillTargets: [
    drill("accountId", "/accounting/gl", "دفتر الأستاذ", "General ledger", "accounting.journal_entries.view"),
  ],
  run: async (_ctx, params) => {
    const { segmentStatements } = reportingServices();
    const hasSegment = params.dimensionCode !== undefined && params.valueId !== undefined;
    const statement = await segmentStatements.incomeStatement({
      fromDate: params.dateFrom!,
      toDate: params.dateTo!,
      ...(hasSegment
        ? { dimensionCode: params.dimensionCode, valueId: params.valueId }
        : {}),
      ...(params.book !== undefined ? { book: params.book } : {}),
    });
    const line = (section: string, lines: readonly { accountId: string; code: string; name: string; nameAr: string; purposeKeys: readonly string[]; presented: string; ytd: string }[]) =>
      lines.map((row) => ({
        key: `${section}:${row.accountId}`,
        values: {
          section,
          code: row.code,
          name: row.name,
          nameAr: row.nameAr,
          presented: row.presented,
          ytd: row.ytd,
        },
      }));
    const revenueRows = statement.revenue.map((row) => ({
      key: `revenue:${row.accountId}`,
      values: {
        section: row.isContra ? "contra" : "revenue",
        code: row.code,
        name: row.name,
        nameAr: row.nameAr,
        presented: row.presented,
        ytd: row.ytd,
      },
    }));
    return {
      columns: [
        col("section", "القسم", "Section"),
        col("code", "الرمز", "Code"),
        col("name", "الحساب", "Account"),
        moneyCol("presented", "الفترة", "Period"),
        moneyCol("ytd", "من بداية السنة", "YTD"),
      ],
      groups: [],
      rows: [...revenueRows, ...line("cogs", statement.cogs), ...line("expenses", statement.expenses)],
      totals: [
        { id: "netRevenue", kind: "sum", label: bilingual("صافي الإيرادات", "Net revenue"), amount: statement.totals.netRevenue },
        { id: "grossProfit", kind: "sum", label: bilingual("الربح الإجمالي", "Gross profit"), amount: statement.totals.grossProfit },
        { id: "netIncome", kind: "sum", label: bilingual("صافي الربح", "Net income"), amount: statement.totals.netIncome },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "غياب بُعد القطاع يعني الكتاب المجمّع؛ خيار الكتاب الغائب هو IFRS (وسم NULL = ركيزة IFRS) — حكم (د)",
          "An absent segment clause means the consolidated book; an absent book clause means IFRS (the NULL tag IS the IFRS pillar) — the ruling (د)",
        ),
      ],
    };
  },
});
