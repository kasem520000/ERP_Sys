import { z } from "zod";

import { assertDecl, bilingual, col, defineReport, drill, ISO_DATE, LOCALE, moneyCol, source } from "../kit";
import { nettingStatement } from "../accounting-depth/depth-queries";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04; REPORT_CATALOG's PHASE-053
 * row): `treasury.netting-statement` — the netting register's own
 * applications with the documents' G-69 header figures (arApplied/
 * apApplied the engine stamps): per application the applied amount at
 * its own effective rate + the carried base (the X-axis figure), with
 * the G-69 zero-sum carried as a BLOCK-ON-FAIL assertion (per document
 * arApplied == apApplied — the engine's own header law).
 *
 * Permission `accounting.netting.manage` (matrix §3.30 — the §12
 * module-register reuse rule — the same key the netting routes ride).
 */

const G69_ZERO_SUM = assertDecl(
  "netting-g69-zero-sum",
  "Per document the AR applied total equals the AP applied total (G-69 — the header figures the engine stamps)",
  "مجموع المطبّق المدين لا يساوي مجموع المطبّق الدائن لمستند (G-69)",
  "A document's AR applied total does not equal its AP applied total (G-69)",
);

export const treasuryNettingStatementContract = defineReport({
  id: "treasury.netting-statement",
  version: 1,
  title: bilingual("كشف المقاصة", "Netting Statement"),
  category: "treasury",
  description: bilingual(
    "كشف مقاصة الذمم: تطبيقات سجل المقاصة بأرقام المستندات نفسها (إجمالا المدين والدائن المطبّقان كما ختمهما المحرك) وكل تطبيق بمبلغه وأساسه المحمَّل وسعره الفعّال — مع ربط G-69 الحاجز للتصدير",
    "The partner-netting statement: the netting register's applications with the documents' own G-69 header figures (the AR/AP applied totals the engine stamps) and every application's amount, carried base and effective rate — with the G-69 block-on-fail tie",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE.optional(),
    dateTo: ISO_DATE.optional(),
    partnerId: z.string().min(1).optional(),
    status: z.string().min(1).max(30).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "accounting.netting.manage",
  dataSources: [
    source(
      "accounting",
      "nettingStatement (the W-56 register's own applications + the documents' G-69 header figures — the engine's own stamps, zero parallel computation)",
      ["partner_netting_documents", "partner_netting_applications"],
      "تطبيقات سجل المقاصة بأرقام المحرك نفسها",
      "The netting register's applications with the engine's own figures",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: ["docNo"],
    measures: [{ id: "appliedBase", kind: "sum" }],
    sorting: [{ by: "docNo", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: true },
  freshness: { semantics: "current", cacheTtlSeconds: 300, invalidationEvents: ["netting.posted"] },
  assertions: [G69_ZERO_SUM],
  drillTargets: [
    drill("docId", "/accounting/netting", "مقاصة الذمم", "Partner netting", "accounting.netting.manage"),
  ],
  run: async (_ctx, params) => {
    const rows = await nettingStatement({
      ...(params.partnerId !== undefined ? { partnerId: params.partnerId } : {}),
      ...(params.status !== undefined ? { status: params.status } : {}),
    });
    // The G-69 fold: per document the engine's own header figures
    // compared (arApplied == apApplied — the engine's stamps, never a
    // re-sum of the applications).
    const byDoc = new Map<string, { ar: string; ap: string }>();
    for (const row of rows) {
      if (!byDoc.has(row.docId)) {
        byDoc.set(row.docId, { ar: row.arApplied, ap: row.apApplied });
      }
    }
    const offenders = [...byDoc.entries()].filter(
      ([, figures]) => figures.ar !== figures.ap,
    );
    const g69Ok = offenders.length === 0;
    const inWindow = (row: (typeof rows)[number]): boolean =>
      (params.dateFrom === undefined || row.entryDate >= params.dateFrom) &&
      (params.dateTo === undefined || row.entryDate <= params.dateTo);
    const windowed = rows.filter(inWindow);
    return {
      columns: [
        col("docNo", "المستند", "Document"),
        col("entryDate", "التاريخ", "Date", "date"),
        col("docStatus", "الحالة", "Status", "status"),
        col("side", "الجانب", "Side", "status"),
        col("source", "المصدر", "Source"),
        moneyCol("appliedAmount", "المطبَّق", "Applied"),
        moneyCol("appliedBase", "الأساس المحمَّل", "Carried base"),
        col("exchangeRate", "السعر", "Rate", "qty"),
        col("pairKey", "مفتاح الزوج", "Pair key"),
      ],
      groups: [],
      rows: windowed.map((row, index) => ({
        key: `${row.docId}:${row.side}:${row.sourceId}:${index}`,
        values: {
          docNo: row.docNo,
          entryDate: row.entryDate.slice(0, 10),
          docStatus: row.docStatus,
          side: row.side,
          source: `${row.sourceType}:${row.sourceId.slice(0, 8)}`,
          appliedAmount: row.appliedAmount,
          appliedBase: row.appliedBase,
          exchangeRate: row.exchangeRate,
          pairKey: row.pairKey.slice(0, 8),
        },
      })),
      totals: [
        { id: "documents", kind: "sum", label: bilingual("مستندات", "documents"), amount: String(byDoc.size) },
      ],
      assertionResults: [
        {
          id: "netting-g69-zero-sum",
          status: g69Ok ? "PASS" : "FAIL",
          detail: g69Ok
            ? undefined
            : bilingual(
                `مستندات غير متوازنة: ${offenders.length}`,
                `Unbalanced document(s): ${offenders.length}`,
              ),
        },
      ],
      notes: [
        bilingual(
          "الأساس المحمَّل هو رقم سطر الضبط (محور X)؛ سعر كل تطبيق فعّال (الأساس ÷ المبلغ) — لا سعر مختلق",
          "The carried base is the control-line figure (the X-axis); each application's rate is effective (base ÷ amount) — never fabricated",
        ),
      ],
    };
  },
});
