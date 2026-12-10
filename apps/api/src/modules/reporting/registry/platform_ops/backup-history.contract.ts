import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import { ISO_DATE, LOCALE, assertDecl, bilingual, col, defineReport, drill, source } from "../kit";
import { reportingServices } from "../services";
import type { BackupHistoryRow } from "./platform-ops-queries";

/**
 * PHASE-059 (W-157 — T-05, CR-29/D-21, dated 2026-12-10; REPORT_CATALOG's
 * PHASE-059 row): `platform.backup-history` — the tenant's backup +
 * recorded-drill register within the window (D-21's own letter: «backup
 * + drill evidence over tenant_backup_jobs — the timings, the outcomes,
 * the drift deltas»): one row per register row (the source rows AND the
 * drill rows), the recorded-drill evidence rendered from the register's
 * own columns — the drift record, the SQL-extracted restore/verify
 * timings, the outcome + the error verbatim.
 *
 * Permission `platform.backups` (matrix §3.35 — the 0195-seeded key;
 * the §12 module-register reuse rule; the 0060 law) — the run path is
 * the OPERATOR plane (the console's export route; the platformDriven
 * exemption).
 *
 * THE EVIDENCE LAW: the phase_timings jsonb renders ONLY its recorded
 * restoreMs/verifyMs axes (extracted inside the SQL); the drift record
 * + the error column render verbatim (the register's own recorded
 * verdict, never a re-derivation); the artifact bytes render as the
 * register's own bigint wire text.
 */

const DRIFT_VERDICT_LAW = assertDecl(
  "drift-verdict-law",
  "Every COMPLETED drill row carries its recorded drift row count and its drift checksum; every FAILED row carries its recorded error — the register's own recorded verdict renders, never a re-derivation, and a completed non-drill row never carries drift evidence",
  "صف تدريب مكتمل بلا سجل انحراف، أو صف فاشل بلا خطأ مسجل، أو انحراف على صف غير تدريبي — التصدير محجوب",
  "A completed drill row without its drift record, a failed row without its recorded error, or drift evidence on a non-drill row — export blocked",
);

function driftVerdictResult(rows: readonly BackupHistoryRow[]): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (row.isDrill && row.status === "COMPLETED" && (row.driftRowCount === null || row.driftChecksum === null)) {
      offenders.push(row.jobNo);
    }
    if (row.status === "FAILED" && row.error === null) {
      offenders.push(row.jobNo);
    }
    if (!row.isDrill && row.driftRowCount !== null) {
      offenders.push(row.jobNo);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "drift-verdict-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `صفوف تخالف قانون قرار التدريب: ${offenders.join("، ")}`,
          `Rows violating the drill-verdict law: ${offenders.join(", ")}`,
        ),
  };
}

export const platformBackupHistoryContract = defineReport({
  id: "platform.backup-history",
  version: 1,
  title: bilingual("سجل النسخ الاحتياطي والتدريبات", "Backup & Drill History"),
  category: "platform",
  description: bilingual(
    "سجل النسخ الاحتياطي والتدريبات المسجلة للمستأجر داخل النافذة: صف لكل صف في السجل (صفوف المصدر وصفوف التدريب على السواء)، وقرائن التدريب المسجل مرسومة من أعمدة السجل نفسه — سجل الانحراف (عدد الصفوف والبصمة الكانونية)، وزمنا الاستعادة والتحقق مستخلصان داخل الاستعلام، والحكم (مكتمل/فاشل) والخطأ حرفياً كما سجلهما السجل",
    "The tenant's backup + recorded-drill register within the window: one row per register row (the source rows AND the drill rows), the recorded-drill evidence rendered from the register's own columns — the drift record (the row count + the canonical checksum), the restore/verify timings extracted inside the SQL, and the outcome + the error verbatim as the register recorded them",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    locale: LOCALE,
  }),
  requiredPermission: "platform.backups",
  dataSources: [
    source(
      "platform_ops",
      "PlatformOpsReportQueriesService.backupHistory (the tenant_backup_jobs register's own rows within the window — the source rows and the drill rows; the timings jsonb's restoreMs/verifyMs extracted inside the SQL; zero parallel computation)",
      ["tenant_backup_jobs"],
      "قراءة سجل النسخ وال تدريبات من السجل نفسه داخل النافذة — دون أي إعادة حساب",
      "The backup + drill register's own rows within the window — never recomputed",
    ),
  ],
  scopeRules: { dateRange: "required", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "jobs", kind: "count" }],
    sorting: [{ by: "date", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [DRIFT_VERDICT_LAW],
  drillTargets: [
    drill(
      "jobNo",
      "/platform/tenants",
      "لوحة المستأجرين",
      "The tenants board",
      "platform.backups",
    ),
  ],
  run: async (_ctx, params) => {
    const { platformOpsQueries } = reportingServices();
    const rows = await platformOpsQueries.backupHistory(params.dateFrom!, params.dateTo!);
    const drills = rows.filter((row) => row.isDrill && row.status === "COMPLETED");
    const failed = rows.filter((row) => row.status === "FAILED");
    return {
      columns: [
        col("jobNo", "رقم المهمة", "Job No"),
        col("kind", "النوع", "Kind"),
        col("status", "الحكم", "Status", "status"),
        col("isDrill", "تدريب", "Drill"),
        col("rowCount", "الصفوف", "Rows", "qty"),
        col("artifactBytes", "حجم الأثر", "Artifact bytes", "qty"),
        col("durationMs", "الزمن الكلي (ms)", "Wall (ms)", "qty"),
        col("restoreMs", "الاستعادة (ms)", "Restore (ms)", "qty"),
        col("verifyMs", "التحقق (ms)", "Verify (ms)", "qty"),
        col("driftRowCount", "انحراف الصفوف", "Drift rows", "qty"),
        col("driftChecksum", "بصمة الانحراف", "Drift checksum"),
        col("error", "الخطأ المسجل", "Recorded error"),
        col("createdAt", "وقت الإنشاء", "Created at", "date"),
        col("completedAt", "وقت الإكمال", "Completed at", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.id,
        values: {
          jobNo: row.jobNo,
          kind: row.kind,
          status: row.status,
          isDrill: row.isDrill ? "✓" : "—",
          rowCount: row.rowCount === null ? "—" : String(row.rowCount),
          artifactBytes: row.artifactBytes === null ? "—" : row.artifactBytes,
          durationMs: row.durationMs === null ? "—" : String(row.durationMs),
          restoreMs: row.restoreMs === null ? "—" : row.restoreMs,
          verifyMs: row.verifyMs === null ? "—" : row.verifyMs,
          driftRowCount: row.driftRowCount === null ? "—" : String(row.driftRowCount),
          driftChecksum: row.driftChecksum ?? "—",
          error: row.error ?? "—",
          createdAt: row.createdAt.slice(0, 19).replace("T", " "),
          completedAt: row.completedAt === null ? "—" : row.completedAt.slice(0, 19).replace("T", " "),
        },
      })),
      totals: [
        {
          id: "jobs",
          kind: "sum",
          label: bilingual(
            `المهام: ${rows.length} (تدريبات ناجحة: ${drills.length} · فاشلة: ${failed.length})`,
            `jobs: ${rows.length} (completed drills: ${drills.length} · failed: ${failed.length})`,
          ),
          amount: String(rows.length),
        },
      ],
      assertionResults: [driftVerdictResult(rows)],
      notes: [
        bilingual(
          "زمنا الاستعادة والتحقق مستخلصان داخل الاستعلام من عمود phase_timings نفسه (بيانات السجل، لا إعادة حساب)؛ سجل الانحراف والخطأ يُرسمان حرفياً كما سجلهما السجل",
          "The restore/verify timings extract inside the SQL from the phase_timings column itself (the register's own data, never recomputed); the drift record + the error render verbatim as the register recorded them",
        ),
      ],
    };
  },
});
