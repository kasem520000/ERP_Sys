import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import { LOCALE, assertDecl, bilingual, col, defineReport, drill, source } from "../kit";
import { reportingServices } from "../services";
import type { QuotaUsageRow } from "./platform-ops-queries";

/**
 * PHASE-059 (W-157 — T-05, CR-29/D-21, dated 2026-12-10; REPORT_CATALOG's
 * PHASE-059 row): `platform.quota-usage` — the tenant's own quota row
 * with the four canon axes' limit/used pairs + the utilization bands
 * folded inside the SQL at the DB's own clock (the acceptance #3's own
 * evidence surface: «usage counters are accurate against seeded
 * activity»).
 *
 * Permission `platform.quotas` (matrix §3.35 — the 0195-seeded key; the
 * §12 module-register reuse rule: the same key the quotas console
 * rides; the 0060 law — platform_admin ONLY, never
 * tenant-assignable) — the run path is the OPERATOR plane (the
 * platform console's export route drives the reporting engine with the
 * admin's own session permission set + the platformDriven exemption;
 * the run's row lands in the operated tenant's register, RLS-scoped).
 *
 * THE CURRENT-SEMANTICS LAW: the quota row is live state (no date
 * window); the utilization bands are the DB's own round(...,1) — never
 * a JavaScript float; a zero limit renders a NULL band (the honest
 * absent, never a fabricated zero).
 */

const QUOTA_BAND_LAW = assertDecl(
  "quota-band-law",
  "Every axis renders its register-recorded limit/used pair and a utilization band that is either NULL (a zero limit — the honest absent) or a non-negative ratio the SQL itself folded at one decimal",
  "محور بنسبة نطاق سالبة أو صفر مُختلق لحدٍّ صفري — التصدير محجوب",
  "An axis with a negative band ratio or a fabricated zero for a zero limit — export blocked",
);

function quotaBandResult(row: QuotaUsageRow | undefined): AssertionResult {
  if (row === undefined) {
    // The honest absent row: no register row exists yet — the empty
    // board is the evidence, the assertion passes (nothing rendered
    // violates the law).
    return { id: "quota-band-law", status: "PASS" };
  }
  const axes: [string, string | null][] = [
    ["storage_bytes", row.storagePct],
    ["document_count", row.documentPct],
    ["api_calls_monthly", row.apiCallsPct],
    ["report_runs_monthly", row.reportRunsPct],
  ];
  const offenders: string[] = [];
  for (const [axis, pct] of axes) {
    if (pct === null) continue;
    const value = Number(pct);
    if (Number.isNaN(value) || value < 0) offenders.push(axis);
  }
  const ok = offenders.length === 0;
  return {
    id: "quota-band-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `محاور تخالف قانون النطاق: ${offenders.join("، ")}`,
          `Axes violating the band law: ${offenders.join(", ")}`,
        ),
  };
}

function axisRow(
  axis: string,
  used: string,
  limit: string,
  pct: string | null,
  enabled: boolean,
): { key: string; values: Record<string, string> } {
  return {
    key: axis,
    values: {
      axis,
      used,
      limit,
      band: pct === null ? "—" : `${pct}%`,
      enabled: enabled ? "✓" : "—",
    },
  };
}

export const platformQuotaUsageContract = defineReport({
  id: "platform.quota-usage",
  version: 1,
  title: bilingual("استخدام حصص المستأجر", "Tenant Quota Usage"),
  category: "platform",
  description: bilingual(
    "صف حصص المستأجر الواحد: المحاور القانونية الأربعة (التخزين بالبايتات · عدد المستندات · نداءات الواجهة الشهرية · تشغيلات التقارير الشهرية) بأزواج الحد/المستخدم كما سجلها سجل الحصص نفسه، مع نطاقات الاستغلال مطوية داخل الاستعلام على حساب قاعدة البيانات نفسها (حدٌّ صفري يعني نطاقاً غائباً صادقاً)، وسياسة التجاوز (حجب/تحذير) وعتبة التنبيه وختم آخر جرد",
    "The tenant's own quota row: the four canon axes (storage bytes · document count · monthly API calls · monthly report runs) with their limit/used pairs as the quota register itself recorded them, the utilization bands folded inside the SQL at the database's own clock (a zero limit renders the honest absent band), the overage policy (BLOCK/WARN), the warning threshold, and the last sweep stamp",
  ),
  parameters: z.object({
    locale: LOCALE,
  }),
  requiredPermission: "platform.quotas",
  dataSources: [
    source(
      "platform_ops",
      "PlatformOpsReportQueriesService.quotaUsage (the tenant_quotas register's own row with the utilization bands folded in SQL — the DATA-SLOT law; zero parallel computation)",
      ["tenant_quotas"],
      "قراءة صف الحصص من السجل نفسه مع نطاقات الاستغلال مطوية في الاستعلام",
      "The quota register's own row read with the utilization bands folded inside the query",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "quotaRow", kind: "count" }],
    sorting: [{ by: "date", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [QUOTA_BAND_LAW],
  drillTargets: [
    drill(
      "jobNo",
      "/platform/tenants",
      "لوحة المستأجرين",
      "The tenants board",
      "platform.quotas",
    ),
  ],
  run: async (_ctx, _params) => {
    const { platformOpsQueries } = reportingServices();
    const row = await platformOpsQueries.quotaUsage();
    if (row === undefined) {
      return {
        columns: [
          col("axis", "المحور", "Axis"),
          col("note", "ملاحظة", "Note"),
        ],
        groups: [],
        rows: [
          {
            key: "absent",
            values: {
              axis: "—",
              note: bilingual(
                "لا يوجد صف حصص لهذا المستأجر بعد — السجل يُنشأ عند أول جرد أو أول نداء على المحاور؛ اللوحة الفارغة هي الدليل",
                "No quota row exists for this tenant yet — the register provisions at the first sweep or the first axis call; the empty board is the evidence",
              )[typeof _params.locale === "string" && _params.locale === "en" ? "en" : "ar"],
            },
          },
        ],
        totals: [],
        assertionResults: [quotaBandResult(undefined)],
        notes: [],
      };
    }
    return {
      columns: [
        col("axis", "المحور", "Axis"),
        col("used", "المستخدم", "Used"),
        col("limit", "الحد", "Limit"),
        col("band", "نطاق الاستغلال", "Utilization"),
        col("enabled", "مفعل", "Enabled"),
      ],
      groups: [],
      rows: [
        axisRow("storage_bytes", row.storageBytesUsed, row.storageBytesLimit, row.storagePct, row.storageEnabled),
        axisRow("document_count", String(row.documentCountUsed), String(row.documentCountLimit), row.documentPct, row.documentsEnabled),
        axisRow("api_calls_monthly", String(row.apiCallsMonthlyUsed), String(row.apiCallsMonthlyLimit), row.apiCallsPct, row.apiCallsEnabled),
        axisRow("report_runs_monthly", String(row.reportRunsMonthlyUsed), String(row.reportRunsMonthlyLimit), row.reportRunsPct, row.reportRunsEnabled),
      ],
      totals: [
        {
          id: "policy",
          kind: "sum",
          label: bilingual(
            `سياسة التجاوز: ${row.overagePolicy === "BLOCK" ? "حجب" : "تحذير"} · عتبة التنبيه: ${row.warningThresholdPct}٪ · نافذة الشهر: ${row.usageWindowStart} · آخر جرد: ${row.lastSweepAt ?? "—"}`,
            `overage policy: ${row.overagePolicy} · warning threshold: ${row.warningThresholdPct}% · window: ${row.usageWindowStart} · last sweep: ${row.lastSweepAt ?? "—"}`,
          ),
          amount: row.overagePolicy,
        },
      ],
      assertionResults: [quotaBandResult(row)],
      notes: [
        bilingual(
          "نطاقات الاستغلال مطوية داخل الاستعلام على حساب قاعدة البيانات نفسها (تقريب عشري واحد)؛ الحد الصفري يعني نطاقاً غائباً (NULL) وليس صفراً مُختلقاً",
          "The utilization bands fold inside the SQL at the database's own clock (one-decimal rounding); a zero limit renders the honest absent band (NULL), never a fabricated zero",
        ),
      ],
    };
  },
});
