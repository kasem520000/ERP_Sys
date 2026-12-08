import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import { ISO_DATE, LOCALE, assertDecl, bilingual, col, defineReport, drill, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08; REPORT_CATALOG's
 * PHASE-057 row): `analytics.schedule-deliveries` — the F-7 closure's
 * own evidence ledger at the tenant's breadth: one row per scheduled
 * run (report_runs with its schedule linkage) with the schedule
 * register's axes (scheduleNo · name · cron · channels · format) + the
 * delivery record's own artifact axes (format · bytes · sha256) + the
 * per-recipient dispatch counts (QUEUED / SKIPPED_NO_ADDRESS /
 * ENQUEUE_FAILED) folded inside the SQL from the delivery jsonb's own
 * recipients array — the sweep's own records, zero parallel
 * computation (the DATA-SLOT law).
 *
 * THE AUDIT-LOG LAW: a schedule that never fired carries no delivery
 * evidence, so it carries no row here — the never-fired register axes
 * live on the schedules board (`/analytics/schedules`), never a
 * fabricated audit line.
 *
 * Permission `analytics.schedules` (matrix §3.33 — the 0179-seeded
 * key; the §12 module-register reuse rule: the same key the
 * schedules board + the W-120 session-plane routes ride).
 */

const DELIVERY_VOCABULARY = assertDecl(
  "delivery-status-vocabulary",
  "Every per-recipient dispatch status sits on the fire path's own ladder (QUEUED · SKIPPED_NO_ADDRESS · ENQUEUE_FAILED) and the counts tie: queued + skipped + failed = the recipients total on every row",
  "قيمة خارج مفردات حالات التسليم أو عدادات لا تتطابق — التصدير محجوب",
  "A value outside the delivery-status vocabulary or counts that do not tie — export blocked",
);

function deliveryVocabularyResult(
  rows: readonly {
    runId: string;
    recipientCount: number;
    queuedCount: number;
    skippedCount: number;
    failedCount: number;
  }[],
): AssertionResult {
  const offenders = rows.filter(
    (row) =>
      row.queuedCount + row.skippedCount + row.failedCount !== row.recipientCount ||
      row.queuedCount < 0 ||
      row.skippedCount < 0 ||
      row.failedCount < 0,
  );
  const ok = offenders.length === 0 && rows.every((row) =>
    [row.queuedCount, row.skippedCount, row.failedCount].every(
      (count) => count >= 0 && count <= row.recipientCount,
    ),
  );
  return {
    id: "delivery-status-vocabulary",
    status: ok && offenders.length === 0 ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `صفوف لا تتطابق عداداتها: ${offenders.map((row) => row.runId.slice(0, 8)).join("، ")}`,
          `Rows whose counts do not tie: ${offenders.map((row) => row.runId.slice(0, 8)).join(", ")}`,
        ),
  };
}

export const analyticsScheduleDeliveriesContract = defineReport({
  id: "analytics.schedule-deliveries",
  version: 1,
  title: bilingual("سجل تسليم الجدولة", "Schedule Deliveries"),
  category: "analytics",
  description: bilingual(
    "سجل تدقيق تسليم الجدولة على المنشأة: لكل تشغيل مجدول (مرتبط بجدوله) محاور السجل (الرقم · الاسم · كرون · القنوات · الصيغة) ومرافقه التسليم من سجل التشغيل نفسه (صيغة الأثر · حجمه · بصمته) وعدادات تسليم المستلمين مطوية داخل الاستعلام من صفيف المستلمين في سجل التسليم — سجل أدلة إغلاق F-7 كما كتبه الجاري الدوري، بلا أي إعادة حساب",
    "The tenant's scheduled-delivery audit log: per scheduled run (linked to its schedule) the register axes (No · name · cron · channels · format) + the run's own delivery record (the artifact's format · bytes · sha256) + the per-recipient dispatch counts folded inside the SQL from the delivery record's own recipients array — the F-7 closure's evidence ledger as the sweep wrote it, zero parallel computation",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    status: z.enum(["SUCCEEDED", "FAILED"]).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "analytics.schedules",
  dataSources: [
    source(
      "analytics",
      "AnalyticsReportQueriesService.scheduleDeliveries (the delivery audit log over report_schedules × report_runs.delivery — the per-recipient counts folded inside the SQL from the delivery jsonb's own records)",
      ["report_schedules", "report_runs"],
      "قراءة سجلي الجدولة والتشغيل مع أدلة التسليم كما كتبها الجاري الدوري",
      "The schedules + runs registers' own read with the delivery evidence the sweep itself wrote",
    ),
  ],
  scopeRules: { dateRange: "required", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [
      { id: "recipientCount", kind: "sum" },
      { id: "queuedCount", kind: "sum" },
    ],
    sorting: [{ by: "date", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [DELIVERY_VOCABULARY],
  drillTargets: [
    drill(
      "scheduleId",
      "/analytics/schedules",
      "لوحة الجدولة والتسليم",
      "The schedules & delivery board",
      "analytics.schedules",
    ),
  ],
  run: async (_ctx, params) => {
    const { analyticsQueries } = reportingServices();
    const all = await analyticsQueries.scheduleDeliveries({
      from: params.dateFrom!,
      to: params.dateTo!,
    });
    // The status filter narrows (the W-111 register-ladder precedent —
    // the run's own lifecycle, never a recomputation).
    const rows =
      params.status === undefined ? all : all.filter((row) => row.runStatus === params.status);
    const recipients = rows.reduce((sum, row) => sum + row.recipientCount, 0);
    const queued = rows.reduce((sum, row) => sum + row.queuedCount, 0);
    return {
      columns: [
        col("scheduleNo", "رقم الجدولة", "Schedule No"),
        col("scheduleName", "الاسم", "Name"),
        col("reportKey", "التقرير", "Report"),
        col("cronExpr", "كرون", "Cron"),
        col("channels", "القنوات", "Channels"),
        col("format", "الصيغة", "Format"),
        col("runStatus", "حالة التشغيل", "Run status", "status"),
        col("artifact", "الأثر", "Artifact"),
        col("artifactBytes", "الحجم", "Bytes", "qty"),
        col("recipientCount", "المستلمون", "Recipients", "qty"),
        col("queuedCount", "قُدِّم للطابور", "Queued", "qty"),
        col("skippedCount", "تخطي (لا عنوان)", "Skipped", "qty"),
        col("failedCount", "فشل التسليم", "Failed", "qty"),
        col("ranAt", "وقت التشغيل", "Ran at", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.runId,
        values: {
          scheduleNo: row.scheduleNo,
          scheduleName: row.scheduleName,
          reportKey: row.reportKey,
          cronExpr: row.cronExpr,
          channels: row.channels.join(" · "),
          format: row.format,
          runStatus: row.runStatus,
          artifact:
            row.artifactFormat === null
              ? "—"
              : `${row.artifactFormat} · ${(row.artifactSha256 ?? "").slice(0, 12)}`,
          artifactBytes: row.artifactBytes === null ? "—" : String(row.artifactBytes),
          recipientCount: String(row.recipientCount),
          queuedCount: String(row.queuedCount),
          skippedCount: String(row.skippedCount),
          failedCount: String(row.failedCount),
          ranAt: row.ranAt.slice(0, 19).replace("T", " "),
        },
      })),
      totals: [
        {
          id: "runs",
          kind: "sum",
          label: bilingual(
            `تشغيلات مجدولة: ${rows.length} · مستلمون: ${recipients} (قُدِّم للطابور: ${queued})`,
            `scheduled runs: ${rows.length} · recipients: ${recipients} (queued: ${queued})`,
          ),
          amount: String(rows.length),
        },
      ],
      assertionResults: [deliveryVocabularyResult(rows)],
      notes: [
        bilingual(
          "عدادات المستلمين تُطوى داخل الاستعلام من صفيف المستلمين في سجل التسليم كما كتبه مسار التشغيل (قانون خانة البيانات)؛ الجدولة التي لم تُطلَق لا تحمل سطراً هنا — لا دليل تسليم، لا سجل تدقيق مُختلق",
          "The per-recipient counts are folded inside the SQL from the delivery record's own recipients array as the fire path wrote it (the DATA-SLOT law); a schedule that never fired carries no row here — no delivery evidence, no fabricated audit line",
        ),
      ],
    };
  },
});
