import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import { ISO_DATE, LOCALE, assertDecl, bilingual, col, defineReport, drill, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08; REPORT_CATALOG's
 * PHASE-057 row): `analytics.kpi-snapshot-history` — the KPI trend
 * export: one row per materialized snapshot with the definition's own
 * axes (kpiNo · key · grain · direction) + the snapshot's own
 * value/target/status/error — the tiles' own spark source (the snapshots
 * ascending), every figure the KPI engine's own record (the DATA-SLOT
 * law — zero parallel computation).
 *
 * THE HONEST STATUS LADDER at the export face (the acceptance #4 law):
 * a FAILED row carries its readable error detail on its own column; an
 * OK row carries its value — NEVER a silent zero. The block-on-fail
 * assertion re-checks the vocabulary at render time: an off-ladder
 * status or an OK row without a value blocks the export.
 *
 * Permission `analytics.kpi_engine` (matrix §3.33 — the 0179-seeded
 * key; the §12 module-register reuse rule: the same key the KPI
 * definitions board + the snapshot materialization trigger ride).
 */

const SNAPSHOT_VOCABULARY = assertDecl(
  "snapshot-status-vocabulary",
  "Every row's status sits on the honest ladder (OK · FAILED), every OK row carries its value, and every FAILED row carries its readable error detail — never a silent zero",
  "حالة خارج المفردة أو صف ناجح بلا قيمة أو صف فاشل بلا تفصيل — التصدير محجوب",
  "A status outside the vocabulary, an OK row without its value, or a FAILED row without its error detail — export blocked",
);

function snapshotVocabularyResult(
  rows: readonly { kpiId: string; status: string; value: string | null; errorDetail: string | null }[],
): AssertionResult {
  const offenders = rows.filter(
    (row) =>
      (row.status !== "OK" && row.status !== "FAILED") ||
      (row.status === "OK" && row.value === null) ||
      (row.status === "FAILED" && (row.value !== null || row.errorDetail === null)),
  );
  const ok = offenders.length === 0;
  return {
    id: "snapshot-status-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `صفوف خارج المفردة أو بلا قيمتها الصادقة: ${offenders.map((row) => row.kpiId.slice(0, 8)).join("، ")}`,
          `Off-vocabulary or dishonest rows: ${offenders.map((row) => row.kpiId.slice(0, 8)).join(", ")}`,
        ),
  };
}

export const analyticsKpiSnapshotHistoryContract = defineReport({
  id: "analytics.kpi-snapshot-history",
  version: 1,
  title: bilingual("تاريخ لقطات المؤشرات", "KPI Snapshot History"),
  category: "analytics",
  description: bilingual(
    "تصدير اتجاه مؤشرات الأداء على المنشأة: لكل لقطة مجسدة محاور تعريفها (الرقم · المفتاح · حبيبة الفترة · الاتجاه) وقيمتها وهدفها المجمد وحالتها وتفصيل خطئها إن فشلت — قراءة اللقطات نفسها كما كتبها محرك المؤشرات، بلا أي إعادة حساب؛ الصف الفاشل يحمل تفصيله المقروء لا صفراً صامتاً",
    "The tenant's KPI trend export: per materialized snapshot its definition's axes (No · key · period grain · direction) + its value, its frozen target, its status, and its readable error detail when FAILED — the snapshot engine's own rows verbatim, zero parallel computation; a FAILED row carries its readable error, never a silent zero",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    status: z.enum(["OK", "FAILED"]).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "analytics.kpi_engine",
  dataSources: [
    source(
      "analytics",
      "AnalyticsReportQueriesService.kpiSnapshotHistory (the KPI trend export over kpi_definitions × kpi_snapshots — the materialized values the sweep itself computed, read verbatim)",
      ["kpi_definitions", "kpi_snapshots"],
      "قراءة تعريفات المؤشرات ولقطاتها المجسدة كما كتبها المحرك",
      "The KPI definitions + their materialized snapshots — the engine's own read",
    ),
  ],
  scopeRules: { dateRange: "required", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "snapshots", kind: "count" }],
    sorting: [{ by: "text", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [SNAPSHOT_VOCABULARY],
  drillTargets: [
    drill(
      "kpiId",
      "/analytics/dashboards",
      "لوحات المؤشرات",
      "The KPI dashboards",
      "analytics.kpi_engine",
    ),
  ],
  run: async (_ctx, params) => {
    const { analyticsQueries } = reportingServices();
    const all = await analyticsQueries.kpiSnapshotHistory({
      from: params.dateFrom!,
      to: params.dateTo!,
    });
    // The status filter narrows (the honest ladder's own axis, never a
    // recomputation — the W-111 register-ladder precedent).
    const rows =
      params.status === undefined ? all : all.filter((row) => row.status === params.status);
    const failed = rows.filter((row) => row.status === "FAILED").length;
    return {
      columns: [
        col("kpiNo", "رقم المؤشر", "KPI No"),
        col("kpiKey", "المفتاح", "Key"),
        col("kpiName", "الاسم", "Name"),
        col("datasetId", "مجموعة البيانات", "Dataset"),
        col("measureId", "المقياس", "Measure"),
        col("periodGrain", "حبيبة الفترة", "Grain"),
        col("direction", "الاتجاه", "Direction"),
        col("periodStart", "بداية الفترة", "Period start", "date"),
        col("periodEnd", "نهاية الفترة", "Period end", "date"),
        col("value", "القيمة", "Value", "qty"),
        col("targetValue", "الهدف", "Target", "qty"),
        col("status", "الحالة", "Status", "status"),
        col("errorDetail", "تفصيل الخطأ", "Error detail"),
        col("computedAt", "وقت الحساب", "Computed at", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: `${row.kpiId}:${row.periodStart}`,
        values: {
          kpiNo: row.kpiNo,
          kpiKey: row.kpiKey,
          kpiName: row.kpiName,
          datasetId: row.datasetId,
          measureId: row.measureId,
          periodGrain: row.periodGrain,
          direction: row.direction,
          periodStart: row.periodStart,
          periodEnd: row.periodEnd,
          value: row.value ?? "—",
          targetValue: row.targetValue ?? "—",
          status: row.status,
          errorDetail: row.errorDetail ?? "—",
          computedAt: row.computedAt.slice(0, 19).replace("T", " "),
        },
      })),
      totals: [
        {
          id: "snapshots",
          kind: "sum",
          label: bilingual(
            `لقطات: ${rows.length} · فاشلة (بلا صمت): ${failed}`,
            `snapshots: ${rows.length} · FAILED (honest): ${failed}`,
          ),
          amount: String(rows.length),
        },
      ],
      assertionResults: [snapshotVocabularyResult(rows)],
      notes: [
        bilingual(
          "كل رقم هو قيمة اللقطة المجسدة كما كتبها محرك المؤشرات (قانون خانة البيانات)؛ الهدف المجمد عند وقت الحساب — قد يتغير لاحقاً واللقطة تحفظه صادقاً؛ الصف الفاشل يحمل تفصيله المقروء في عموده",
          "Every figure is the materialized snapshot's own value as the KPI engine wrote it (the DATA-SLOT law); the target is frozen at compute time — it may change later while the snapshot keeps it honest; a FAILED row carries its readable detail on its own column",
        ),
      ],
    };
  },
});
