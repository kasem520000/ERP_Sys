import { z } from "zod";

import { bilingual, col, defineReport, ISO_DATE, LOCALE, moneyCol, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-054 (W-80 — T-16, dated 2026-12-05; REPORT_CATALOG's PHASE-054
 * row): `tax.multi-year-statement` — the comparative tax position across
 * years per jurisdiction (the W-72 statements surface's own fold: the
 * recorded figure families — RUNS the POSTED CIT provisions ·
 * DECLARATIONS the filed book · CERTIFICATES the WHT deducted face —
 * every amount the register's own recorded string, folded per year
 * INSIDE the SQL; the per-year totals the SQL's own, never a JS-side
 * sum), building on the dimension storage from PHASE-053.
 *
 * Permission `tax.provisions.view` (the 0152-seeded §3.7 key — the §12
 * module-register reuse rule; the statements surface rides the
 * provisions keys by the 0152 grant's own letter).
 */
export const taxMultiYearStatementContract = defineReport({
  id: "tax.multi-year-statement",
  version: 1,
  title: bilingual("البيان الضريبي متعدد السنوات", "Multi-Year Tax Statement"),
  category: "tax",
  description: bilingual(
    "الموقف الضريبي المقارن عبر السنوات لكل ولاية: أسرّة الأرقام المسجلة — دورات الاحتياطي المرحّلة والإقرارات المودعة وشهادات الاستقطاع — والمجاميع السنوية طيّة SQL نفسها لا جمعاً في الطبقة العليا",
    "The comparative tax position across years per jurisdiction: the recorded figure families — the POSTED provision runs, the filed declarations and the WHT certificates — with the per-year totals the SQL's own fold, never a JS-side sum",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    jurisdiction: z.string().length(2).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "tax.provisions.view",
  dataSources: [
    source(
      "tax",
      "TaxStatementsService.multiYearPosition (the W-72 statements surface's own fold — every amount the register's own recorded string, grouped per year inside the SQL)",
      ["tax_provision_runs", "tax_declarations", "withholding_certificates", "fiscal_years"],
      "طي الموقف الضريبي متعدد السنوات",
      "The multi-year tax position fold",
    ),
  ],
  scopeRules: { dateRange: "required", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: ["yearName", "taxKind"],
    measures: [{ id: "finalAmount", kind: "sum" }],
    sorting: [
      { by: "yearStart", dir: "asc" },
      { by: "jurisdiction", dir: "asc" },
    ],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: {
    semantics: "current",
    cacheTtlSeconds: 300,
    invalidationEvents: ["provision.posted", "declaration.filed", "wht.certificate-issued"],
  },
  assertions: [],
  drillTargets: [],
  run: async (_ctx, params) => {
    const { taxStatements } = reportingServices();
    const result = await taxStatements.multiYearPosition({
      fromDate: params.dateFrom!,
      toDate: params.dateTo!,
      ...(params.jurisdiction !== undefined
        ? { jurisdiction: params.jurisdiction.toUpperCase() }
        : {}),
    });
    return {
      columns: [
        col("yearName", "السنة", "Year"),
        col("jurisdiction", "الولاية", "Jurisdiction"),
        col("taxKind", "النوع", "Kind", "status"),
        col("source", "المصدر", "Source", "status"),
        col("recordCount", "السجلات", "Records"),
        moneyCol("baseAmount", "الوعاء", "Base"),
        moneyCol("adjustmentsAmount", "التسويات", "Adjustments"),
        moneyCol("finalAmount", "المبلغ النهائي", "Final amount"),
      ],
      groups: [],
      rows: result.rows.map((row) => ({
        key: `${row.yearName}:${row.jurisdiction}:${row.taxKind}:${row.source}`,
        values: {
          yearName: row.yearName,
          jurisdiction: row.jurisdiction,
          taxKind: row.taxKind,
          source: row.source,
          recordCount: String(row.recordCount),
          baseAmount: row.baseAmount === null ? "—" : row.baseAmount,
          adjustmentsAmount: row.adjustmentsAmount === null ? "—" : row.adjustmentsAmount,
          finalAmount: row.finalAmount,
        },
      })),
      totals: result.yearTotals.map((total) => ({
        id: `${total.yearName}:${total.taxKind}:${total.source}`,
        kind: "sum" as const,
        label: bilingual(
          `${total.yearName} · ${total.taxKind} · ${total.source} (${total.recordCount} سجل)`,
          `${total.yearName} · ${total.taxKind} · ${total.source} (${total.recordCount} records)`,
        ),
        amount: total.finalAmount,
      })),
      assertionResults: [],
      notes: [
        bilingual(
          "كل مبلغ سلسلة السجل المسجلة نفسها — المجاميع السنوية طيّة SQL نفسها لكل (سنة، نوع، مصدر) لا جمعاً في الطبقة العليا",
          "Every amount is the register's own recorded string — the per-year totals are the SQL's own fold per (year, kind, source), never a JS-side sum",
        ),
      ],
    };
  },
});
