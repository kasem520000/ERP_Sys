import { z } from "zod";

import { bilingual, col, defineReport, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-056 (W-111 — D-16, dated 2026-12-07; REPORT_CATALOG's PHASE-056
 * row): `integrations.store-imports` — the staging register's own read at
 * the tenant's breadth: the match ladder VERBATIM
 * (PENDING/MATCHED/REVIEW/CONFLICT/DRAFTED/FAILED — the never-auto-post
 * discipline's own face) + the minimum per-line confidence extracted
 * inside the SQL from the match summary's own record + the connection
 * join (the platform · the store · the connection number).
 *
 * Permission `integrations.staging.manage` (matrix §3.32 — the 0169
 * seeded key; the §12 module-register reuse rule).
 */

export const integrationsStoreImportsContract = defineReport({
  id: "integrations.store-imports",
  version: 1,
  title: bilingual("استيراد طلبات المتاجر", "Store order imports"),
  category: "integrations",
  description: bilingual(
    "سجل استيعاب طلبات المتاجر: سلّم حالة المطابقة كما هو (قيد الانتظار/مطابَق/مراجعة/تعارض/مسوّدة/فاشل) وأدنى ثقة مطابقة مستخرجة داخل الاستعلام من ملخص المطابقة نفسه، مع وصل الاتصال (المنصة · المتجر · الرقم)",
    "The store-order staging register: the match ladder VERBATIM (pending/matched/review/conflict/drafted/failed) with the minimum line confidence extracted inside the SQL from the match summary's own record, plus the connection join (platform · store · No)",
  ),
  parameters: z.object({
    matchStatus: z
      .enum(["PENDING", "MATCHED", "REVIEW", "CONFLICT", "DRAFTED", "FAILED"])
      .optional(),
    locale: z.enum(["ar", "en"]),
  }),
  requiredPermission: "integrations.staging.manage",
  dataSources: [
    source(
      "payments_integrations",
      "PaymentsIntegrationsReportQueriesService.storeImports (the staging register's own read — the confidence floor's own face computed inside the SQL from the summary's own lines)",
      ["store_order_staging", "commerce_channel_connections"],
      "قراءة سجل الاستيعاب نفسه وأدنى الثقة من ملخص المطابقة داخل الاستعلام",
      "The staging register's own read with the minimum confidence from the match summary inside the SQL",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "rows", kind: "count" }],
    sorting: [{ by: "date", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [],
  drillTargets: [],
  run: async (_ctx, params) => {
    const { paymentsIntegrationsQueries } = reportingServices();
    const all = await paymentsIntegrationsQueries.storeImports();
    // The match-ladder filter narrows (the W-93 webhook-deliveries
    // precedent — the register's own ladder the filter axis).
    const rows =
      params.matchStatus === undefined
        ? all
        : all.filter((row) => row.matchStatus === params.matchStatus);
    return {
      columns: [
        col("connectionNo", "رقم الاتصال", "Connection"),
        col("platform", "المنصة", "Platform"),
        col("storeName", "المتجر", "Store"),
        col("channelOrderId", "طلب القناة", "Channel order"),
        col("totalAmount", "المبلغ", "Amount", "money"),
        col("matchStatus", "حالة المطابقة", "Match status", "status"),
        col("minConfidence", "أدنى الثقة", "Min confidence", "qty"),
        col("draftInvoiceId", "المسوّدة", "Draft invoice"),
        col("createdAt", "أُنشئ في", "Created at", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.stagingId,
        values: {
          connectionNo: row.connectionNo,
          platform: row.platform,
          storeName: row.storeName,
          channelOrderId: row.channelOrderId,
          totalAmount: `${row.totalAmount} ${row.currencyCode}`,
          matchStatus: row.matchStatus,
          minConfidence: row.minConfidence === null ? "—" : row.minConfidence.toFixed(2),
          draftInvoiceId: row.draftInvoiceId === null ? "—" : row.draftInvoiceId.slice(0, 8),
          createdAt: row.createdAt.slice(0, 19).replace("T", " "),
        },
      })),
      totals: [
        {
          id: "orders",
          kind: "sum",
          label: bilingual(`طلبات: ${rows.length}`, `orders: ${rows.length}`),
          amount: String(rows.length),
        },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "أدنى الثقة يُستخرج داخل الاستعلام من أسطر ملخص المطابقة نفسها (قانون خانة البيانات)؛ الترحيل إلى مسوّدة فاتورة فعل بشري أبداً — الصفوف غير المتطابقة تقف في المراجعة",
          "The minimum confidence is extracted inside the SQL from the match summary's own lines (the DATA-SLOT law); the draft mapping is always a human act — unmatched rows stand in review",
        ),
      ],
    };
  },
});
