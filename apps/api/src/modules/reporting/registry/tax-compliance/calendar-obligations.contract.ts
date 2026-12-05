import { z } from "zod";

import { bilingual, col, defineReport, drill, LOCALE, source } from "../kit";
import { listObligations } from "./queries";

/**
 * PHASE-054 (W-80 — T-16, dated 2026-12-05; REPORT_CATALOG's PHASE-054
 * row): `tax.calendar-obligations` — the obligations tracker VERBATIM
 * (the W-71 materialized register's own rows: the due dates from the
 * periods' own calendar · the completion states · the filed-declaration
 * links — G-08's own face; the reminder sweep itself is the standing
 * isolate's job, never the report's).
 *
 * Permission `tax.calendar.view` (the 0152-seeded §3.7 key — the §12
 * module-register reuse rule: the same key the calendar routes ride).
 */
export const taxCalendarObligationsContract = defineReport({
  id: "tax.calendar-obligations",
  version: 1,
  title: bilingual("التزامات التقويم الضريبي", "Tax Calendar Obligations"),
  category: "tax",
  description: bilingual(
    "الالتزامات المادية كما ولّدها السجل: تاريخ الاستحقاق من تقويم الفترة نفسها وحالة الإنجاز وربط الإقرار المُودَع — التذكير مهمة المسح الدوري القائم لا التقرير، والتقرير قراءة فقط",
    "The materialized obligations as the register generated them: the due dates from the periods' own calendar, the completion states and the filed-declaration links — the reminder ladder is the standing sweep's job, never the report's; a read only",
  ),
  parameters: z.object({
    status: z.enum(["PENDING", "COMPLETED", "CANCELLED"]).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "tax.calendar.view",
  dataSources: [
    source(
      "tax",
      "listObligations (the W-71 tracker's own read — the store's rows, verbatim)",
      ["tax_obligations", "tax_calendar"],
      "قراءة متتبع الالتزامات نفسه",
      "The obligations tracker's own read",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "optional", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "rows", kind: "count" }],
    sorting: [{ by: "dueDate", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: {
    semantics: "current",
    cacheTtlSeconds: 300,
    invalidationEvents: ["obligation.materialized", "obligation.completed"],
  },
  assertions: [],
  drillTargets: [
    drill("calendarId", "/tax/calendar", "التقويم الضريبي", "Tax calendar", "tax.calendar.view"),
  ],
  run: async (_ctx, params) => {
    const rows = await listObligations({
      ...(params.status !== undefined ? { status: params.status } : {}),
    });
    const completed = rows.filter((row) => row.status === "COMPLETED").length;
    return {
      columns: [
        col("periodLabel", "الفترة", "Period"),
        col("dueDate", "تاريخ الاستحقاق", "Due date", "date"),
        col("status", "الحالة", "Status", "status"),
        col("completedAt", "أُنجز في", "Completed at"),
        col("declarationId", "الإقرار المرتبط", "Linked declaration"),
        col("completionNote", "ملاحظة الإنجاز", "Completion note"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.id,
        values: {
          periodLabel: row.periodLabel,
          dueDate: row.dueDate,
          status: row.status,
          completedAt: row.completedAt === null ? "—" : row.completedAt,
          declarationId: row.declarationId === null ? "—" : row.declarationId,
          completionNote: row.completionNote === null ? "—" : row.completionNote,
        },
      })),
      totals: [
        {
          id: "rows",
          kind: "sum",
          label: bilingual("التزامات", "obligations"),
          amount: String(rows.length),
        },
        {
          id: "completed",
          kind: "sum",
          label: bilingual("منجزة", "completed"),
          amount: String(completed),
        },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          "سلّم التذكير (نطاقات 30/7/1 المنفصلة) يشغّله المسح الدوري القائم عبر فئة إشعارات الضرائب — التقرير قراءة فقط",
          "The reminder ladder (the disjoint 30/7/1 bands) runs in the standing sweep through the tax notifications category — the report is a read only",
        ),
      ],
    };
  },
});
