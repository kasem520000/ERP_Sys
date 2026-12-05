import { z } from "zod";

import { bilingual, col, defineReport, drill, ISO_DATE, LOCALE, moneyCol, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-054 (W-80 — T-16, dated 2026-12-05; REPORT_CATALOG's PHASE-054
 * row): `tax.transfer-pricing-extract` — the related-party transaction
 * extracts per counterparty/value band for disclosure preparation
 * (the W-72 statements surface's own fold over the 053 dimension
 * filters — the segment book picker law; the per-partner-year totals
 * the SQL's own, never a JS-side sum) — DATA EXTRACTS ONLY, no TP
 * documentation authoring (the phase's own out-of-scope letter).
 *
 * Permission `tax.transfer_pricing.view` (the 0152-seeded §3.7 key —
 * the §12 module-register reuse rule: the extract's own dedicated
 * view key).
 */
export const taxTransferPricingExtractContract = defineReport({
  id: "tax.transfer-pricing-extract",
  version: 1,
  title: bilingual("مستخرج تسعير التحويل", "Transfer-Pricing Extract"),
  category: "tax",
  description: bilingual(
    "مستخرجات معاملات الأطراف المرتبطة لكل طرف وكل نطاق قيمة لتحضير الإفصاح: الطيّة على مرشّحات الأبعاد (قانون منتقي السجل الجزئي — الاثنان معاً أو لا شيء) — مستخرج بيانات فقط، لا إعداداً لوثائق تسعير التحويل",
    "The related-party transaction extracts per counterparty and value band for disclosure preparation: the fold over the dimension filters (the segment book picker law — both or neither) — data extracts only, never TP documentation authoring",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    dimensionCode: z.string().min(1).max(60).optional(),
    valueId: z.string().uuid().optional(),
    book: z.enum(["IFRS", "ZAKAT"]).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "tax.transfer_pricing.view",
  dataSources: [
    source(
      "tax",
      "TaxStatementsService.transferPricingExtract (the W-72 statements surface's own fold — the per-counterparty/value-band fold over the 053 dimension filters; the per-partner-year totals the SQL's own)",
      ["journal_lines", "partners", "fiscal_years", "dimension_values"],
      "طيّة مستخرج تسعير التحويل",
      "The transfer-pricing extract fold",
    ),
  ],
  scopeRules: { dateRange: "required", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: ["partnerCode"],
    measures: [
      { id: "debitTotal", kind: "sum" },
      { id: "creditTotal", kind: "sum" },
    ],
    sorting: [
      { by: "partnerCode", dir: "asc" },
      { by: "yearStart", dir: "asc" },
    ],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: {
    semantics: "current",
    cacheTtlSeconds: 300,
    invalidationEvents: ["journal.posted"],
  },
  assertions: [],
  drillTargets: [
    drill(
      "partnerId",
      "/partners",
      "الجهات",
      "Partners",
      "tax.transfer_pricing.view",
    ),
  ],
  run: async (_ctx, params) => {
    const { taxStatements } = reportingServices();
    const result = await taxStatements.transferPricingExtract({
      fromDate: params.dateFrom!,
      toDate: params.dateTo!,
      ...(params.dimensionCode !== undefined ? { dimensionCode: params.dimensionCode } : {}),
      ...(params.valueId !== undefined ? { valueId: params.valueId } : {}),
      ...(params.book !== undefined ? { book: params.book } : {}),
    });
    return {
      columns: [
        col("partnerCode", "رمز الطرف", "Partner code"),
        col("partnerName", "الطرف المرتبط", "Related party"),
        col("yearName", "السنة", "Year"),
        col("band", "النطاق", "Band"),
        col("lineCount", "الأسطر", "Lines"),
        moneyCol("debitTotal", "إجمالي المدين", "Debit total"),
        moneyCol("creditTotal", "إجمالي الدائن", "Credit total"),
      ],
      groups: [],
      rows: result.rows.map((row) => ({
        key: `${row.partnerId}:${row.yearName}:${row.band}`,
        values: {
          partnerCode: row.partnerCode,
          partnerName: row.partnerName,
          yearName: row.yearName,
          band: row.band,
          lineCount: String(row.lineCount),
          debitTotal: row.debitTotal,
          creditTotal: row.creditTotal,
        },
      })),
      totals: result.partnerYearTotals.map((total) => ({
        id: `${total.partnerId}:${total.yearName}`,
        kind: "sum" as const,
        label: bilingual(
          `${total.partnerCode} · ${total.yearName} (${total.lineCount} سطر)`,
          `${total.partnerCode} · ${total.yearName} (${total.lineCount} lines)`,
        ),
        amount: total.debitTotal,
      })),
      assertionResults: [],
      notes: [
        bilingual(
          "مستخرج بيانات لتحضير الإفصاح فقط — إعداد وثائق تسعير التحويل خارج نطاق المرحلة بموجب حرفها",
          "Data extracts for disclosure preparation only — TP documentation authoring is the phase's own out-of-scope letter",
        ),
      ],
    };
  },
});
