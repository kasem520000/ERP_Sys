import { z } from "zod";

import { bilingual, col, defineReport, drill, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-055 (W-93 — D-16, dated 2026-12-06; REPORT_CATALOG's PHASE-055
 * row): `platform.api-usage` — the W-85 counters' own ledger windows at
 * the key's breadth: per key its register axes (keyNo · name · tier ·
 * status · lastUsed) plus the trailing minute/hour window sums
 * computed inside the SQL over the SAME rows the limiter bumps (the
 * DATA-SLOT law — zero parallel computation, never a recomputed rate).
 *
 * Permission `api.usage.view` (matrix §3.31 — the same key the W-85
 * usage panel's own session-plane read rides; the §12 module-register
 * reuse rule).
 */

export const platformApiUsageContract = defineReport({
  id: "platform.api-usage",
  version: 1,
  title: bilingual("استخدام مفاتيح الـ API", "API Key Usage"),
  category: "platform",
  description: bilingual(
    "سجل استخدام مفاتيح الـ API على المنشأة: لكل مفتاح محاوره في السجل (الرقم · الاسم · الشريحة · الحالة · آخر استخدام) ومجموعا نافذتي الدقيقة والساعة من صفوف عدّادات المحدِّد نفسها — قراءة الدفاتر بلا أي إعادة حساب",
    "The tenant's API key usage register: per key its register axes (No · name · tier · status · last used) plus the trailing minute/hour window sums from the limiter's own counter rows — the ledger's own read, zero parallel computation",
  ),
  parameters: z.object({ locale: z.enum(["ar", "en"]) }),
  requiredPermission: "api.usage.view",
  dataSources: [
    source(
      "api_platform",
      "ApiPlatformReportQueriesService.apiUsage (the W-85 counters' ledger windows at the key's breadth — the trailing sums over the limiter's own rows, computed inside the SQL)",
      ["api_keys", "api_usage_counters"],
      "قراءة صفوف عدّادات الاستخدام نفسها بعرض المفاتيح",
      "The usage counter ledger's own read at the keys' breadth",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [
      { id: "minuteCount", kind: "sum" },
      { id: "hourCount", kind: "sum" },
    ],
    sorting: [{ by: "text", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [],
  drillTargets: [
    drill("keyId", "/settings/api-keys", "لوحة المفاتيح", "The API keys board", "api.keys.manage"),
  ],
  run: async () => {
    const { apiPlatformQueries } = reportingServices();
    const rows = await apiPlatformQueries.apiUsage();
    return {
      columns: [
        col("keyNo", "الرقم", "No"),
        col("keyName", "الاسم", "Name"),
        col("tier", "الشريحة", "Tier"),
        col("status", "الحالة", "Status", "status"),
        col("minuteCount", "نافذة الدقيقة", "Minute window", "qty"),
        col("hourCount", "نافذة الساعة", "Hour window", "qty"),
        col("lastUsedAt", "آخر استخدام", "Last used", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.keyId,
        values: {
          keyNo: row.keyNo,
          keyName: row.keyName,
          tier: row.tier,
          status: row.status,
          minuteCount: String(row.minuteCount),
          hourCount: String(row.hourCount),
          lastUsedAt: row.lastUsedAt === null ? "—" : row.lastUsedAt.slice(0, 19).replace("T", " "),
        },
      })),
      totals: [
        {
          id: "keys",
          kind: "sum",
          label: bilingual(`مفاتيح: ${rows.length}`, `keys: ${rows.length}`),
          amount: String(rows.length),
        },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "المجموعان يُحسبان داخل الاستعلام من صفوف العدّادات نفسها التي يكتبها المحدِّد (قانون خانة البيانات)؛ لا يُعرض أي حدّ معدل كرقمٍ مُعاد حسابه — الحدود بيانات منتج في إعدادات المستأجر",
          "The window sums are computed inside the SQL from the same counter rows the limiter itself bumps (the DATA-SLOT law); no rate limit is displayed as a recomputed number — the limits are settings-plane product data",
        ),
      ],
    };
  },
});
