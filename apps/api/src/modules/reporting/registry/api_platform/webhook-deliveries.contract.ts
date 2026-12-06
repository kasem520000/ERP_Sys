import { z } from "zod";

import { bilingual, col, defineReport, drill, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-055 (W-93 — D-16, dated 2026-12-06; REPORT_CATALOG's PHASE-055
 * row): `platform.webhook-deliveries` — the W-88 delivery ledger's own
 * outcome register at the endpoint's breadth: per delivery its endpoint
 * axes + the seq + the event axes + the outcome ladder (status ·
 * attempts · the HTTP status) + the retry aging at the DB's own clock
 * (the minutes in flight for a PENDING row) — the UX-09 console's own
 * figures rendered at the register's breadth.
 *
 * Permission `api.deliveries.view` (matrix §3.31 — the same key the
 * delivery console + the CDC streams' own reads ride; the §12
 * module-register reuse rule).
 */

export const platformWebhookDeliveriesContract = defineReport({
  id: "platform.webhook-deliveries",
  version: 1,
  title: bilingual("تسليمات الويب-هوكس", "Webhook Deliveries"),
  category: "platform",
  description: bilingual(
    "سجل تسليمات الويب-هوكس على المنشأة: لكل تسليم محاور نقطته (الرقم · المسار) ورقمه التسلسلي ومحاور الحدث وسلم النتيجة (الحالة · المحاولات · حالة HTTP) وعمر إعادة المحاولة بتوقيت قاعدة البيانات نفسها — قراءات دفتر التسليم نفسه بلا أي إعادة حساب",
    "The tenant's webhook delivery register: per delivery its endpoint axes (No · URL), its per-endpoint seq, the event axes, and the outcome ladder (status · attempts · the HTTP status) with the retry aging at the database's own clock — the delivery ledger's own read, zero parallel computation",
  ),
  parameters: z.object({
    status: z.enum(["PENDING", "DELIVERED", "EXHAUSTED"]).optional(),
    locale: z.enum(["ar", "en"]),
  }),
  requiredPermission: "api.deliveries.view",
  dataSources: [
    source(
      "api_platform",
      "ApiPlatformReportQueriesService.webhookDeliveries (the W-88 delivery ledger's own outcome register at the endpoint's breadth — the retry aging computed inside the SQL at the DB's own clock)",
      ["webhook_deliveries", "webhook_endpoints"],
      "قراءة دفتر تسليم الويب-هوكس نفسه بعرض النقاط",
      "The webhook delivery ledger's own read at the endpoints' breadth",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "rows", kind: "count" }],
    sorting: [{ by: "text", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [],
  drillTargets: [
    drill("endpointId", "/settings/webhooks", "سجل الويب-هوكس", "The webhooks console", "api.webhooks.manage"),
  ],
  run: async (_ctx, params) => {
    const { apiPlatformQueries } = reportingServices();
    const all = await apiPlatformQueries.webhookDeliveries();
    const rows = params.status === undefined ? all : all.filter((row) => row.status === params.status);
    return {
      columns: [
        col("endpointNo", "النقطة", "Endpoint"),
        col("url", "المسار", "URL"),
        col("seq", "التسلسل", "Seq", "qty"),
        col("eventType", "الحدث", "Event"),
        col("status", "الحالة", "Status", "status"),
        col("attempts", "المحاولات", "Attempts", "qty"),
        col("httpStatus", "HTTP", "HTTP", "qty"),
        col("minutesInFlight", "العمر (دقيقة)", "In flight (min)", "qty"),
        col("lastOutcomeAt", "آخر نتيجة", "Last outcome", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.deliveryId,
        values: {
          endpointNo: row.endpointNo,
          url: row.url,
          seq: String(row.seq),
          eventType: row.eventType,
          status: row.status,
          attempts: String(row.attempts),
          httpStatus: row.httpStatus === null ? "—" : String(row.httpStatus),
          minutesInFlight: row.minutesInFlight === null ? "—" : String(row.minutesInFlight),
          lastOutcomeAt:
            row.lastOutcomeAt === null ? "—" : row.lastOutcomeAt.slice(0, 19).replace("T", " "),
        },
      })),
      totals: [
        {
          id: "rows",
          kind: "sum",
          label: bilingual(`تسليمات: ${rows.length}`, `deliveries: ${rows.length}`),
          amount: String(rows.length),
        },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "العمر يحسبه توقيت قاعدة البيانات داخل الاستعلام (قانون الساعة)؛ الحالة EXHAUSTED وليست FAILED أبدًا (قانون السلم — سلمٌ واحد يبقى صادقًا)",
          "The in-flight age is computed by the database's own clock inside the query (the clock law); the terminal status is EXHAUSTED, never FAILED (the one-ladder naming law)",
        ),
      ],
    };
  },
});
