import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import { ISO_DATE, LOCALE, assertDecl, bilingual, col, defineReport, drill, source } from "../kit";
import { reportingServices } from "../services";
import type { DsrRegisterRow } from "./governance-queries";

/**
 * PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09; REPORT_CATALOG's
 * PHASE-058 row): `governance.dsr-register` — the data-subject-request
 * register export WITH THE SLA AGING (the acceptance #5 evidence
 * surface): one row per request (the register's own axes — the request
 * number · the subject type · the request type · the status ladder · the
 * legal-hold flag · the four clocks received/verified/due/fulfilled)
 * with the aging band folded inside the SQL at the DB's own clock — the
 * register's own due_at against the database's now (the 052 slaAging
 * precedent), never a JavaScript clock, never a recomputed window.
 *
 * THE EVIDENCE LAW: the export renders the REGISTER's axes only — the
 * export_artifact + anonymization_evidence payloads are NEVER selected
 * (the board's own evidence viewers own their rendering; a register
 * export never leaks the subject's exported data back through a
 * report). The INV-042 law rides the row's own legal-hold badge + the
 * erase rows' own evidence stamp — the register's own records, zero
 * parallel computation (the DATA-SLOT law).
 *
 * Permission `governance.dsr` (matrix §3.34 — the 0187-seeded key; the
 * §12 module-register reuse rule: the same key the DSR board + the
 * session-plane routes ride).
 */

const SLA_CLOCK_LAW = assertDecl(
  "dsr-sla-clock-law",
  "Every request's own clocks hold the register's order (due after received, fulfilled after received) and the aging band ties to the register's own due_at: DUE when overdue · DUE_SOON within seven days · ON_TRACK otherwise · NONE only when no clock",
  "ساعة تُخالف ترتيب السجل أو نطاق تقادم لا يطابق تاريخ الاستحقاق — التصدير محجوب",
  "A clock outside the register's order or an aging band that does not tie to the due date — export blocked",
);

function slaClockResult(rows: readonly DsrRegisterRow[]): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    const received = new Date(row.receivedAt).getTime();
    const due = row.dueAt === null ? null : new Date(row.dueAt).getTime();
    const fulfilled = row.fulfilledAt === null ? null : new Date(row.fulfilledAt).getTime();
    if (due !== null && due <= received) {
      offenders.push(row.requestNo);
      continue;
    }
    if (fulfilled !== null && fulfilled < received) {
      offenders.push(row.requestNo);
      continue;
    }
    // The band ties to the register's own due clock (the SQL's own fold
    // — re-checked against the rendered row's own axes).
    if (due === null && row.slaBand !== "NONE") {
      offenders.push(row.requestNo);
      continue;
    }
    if (due !== null) {
      const days = row.slaDaysRemaining;
      if (days === null) {
        offenders.push(row.requestNo);
        continue;
      }
      const expected = days < 0 ? "DUE" : days <= 7 ? "DUE_SOON" : "ON_TRACK";
      if (row.slaBand !== expected) {
        offenders.push(row.requestNo);
      }
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "dsr-sla-clock-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `طلبات تخالف قانون الساعات أو نطاق التقادم: ${offenders.join("، ")}`,
          `Requests violating the clock law or the aging band: ${offenders.join(", ")}`,
        ),
  };
}

export const governanceDsrRegisterContract = defineReport({
  id: "governance.dsr-register",
  version: 1,
  title: bilingual("سجل طلبات أصحاب البيانات", "Data Subject Request Register"),
  category: "governance",
  description: bilingual(
    "تصدير سجل طلبات أصحاب البيانات (GDPR/CCPA) مع تقادم مهلة الاستجابة: لكل طلب محاور السجل (الرقم · نوع الطلب · الحالة · علم الحجز القانوني · الساعات الأربع) ونطاق التقادم مطوي داخل الاستعلام على ساعة قاعدة البيانات نفسها (مستحق · مستحق قريباً · على المسار · بلا ساعة) — سجل الطلبات كما كتبه مكتب الحوكمة، بلا أي إعادة حساب، وبلا أي اختيار لحزم الأدلة (تصدير التصدير · أدلة الإخفاء)",
    "The GDPR/CCPA data-subject-request register export with the SLA aging: per request the register's own axes (the number · the type · the status ladder · the legal-hold flag · the four clocks) and the aging band folded inside the SQL at the database's own clock (DUE · DUE_SOON · ON_TRACK · NONE) — the request register as the governance office recorded it, zero parallel computation, and the evidence payloads (the export artifact · the anonymization evidence) never selected",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    status: z
      .enum(["INTAKE", "VERIFIED", "IN_PROGRESS", "FULFILLED", "REJECTED", "WITHDRAWN"])
      .optional(),
    requestType: z.enum(["ACCESS", "ERASE", "PORTABILITY", "RECTIFICATION"]).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "governance.dsr",
  dataSources: [
    source(
      "governance",
      "GovernanceReportQueriesService.dsrRegister (the DSR register's own read over data_subject_requests — the SLA aging band folded inside the SQL at the DB's own clock; the evidence payloads never selected)",
      ["data_subject_requests"],
      "قراءة سجل طلبات أصحاب البيانات كما كتبه مكتب الحوكمة مع تقادم المهلة على ساعة قاعدة البيانات",
      "The data-subject-request register's own read with the SLA aging folded at the database's own clock",
    ),
  ],
  scopeRules: { dateRange: "required", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "requestCount", kind: "count" }],
    sorting: [{ by: "date", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [SLA_CLOCK_LAW],
  drillTargets: [
    drill(
      "requestNo",
      "/governance/dsr",
      "لوحة طلبات أصحاب البيانات",
      "The data subject requests board",
      "governance.dsr",
    ),
  ],
  run: async (_ctx, params) => {
    const { governanceQueries } = reportingServices();
    const all = await governanceQueries.dsrRegister({
      from: params.dateFrom!,
      to: params.dateTo!,
    });
    // The filters narrow (the W-128 register-ladder precedent — the
    // register's own lifecycle axes, never a recomputation).
    let rows = all;
    if (params.status !== undefined) {
      rows = rows.filter((row) => row.status === params.status);
    }
    if (params.requestType !== undefined) {
      rows = rows.filter((row) => row.requestType === params.requestType);
    }
    const overdue = rows.filter((row) => row.slaDaysRemaining !== null && row.slaDaysRemaining < 0).length;
    const dueSoon = rows.filter((row) => row.slaDaysRemaining !== null && row.slaDaysRemaining >= 0 && row.slaDaysRemaining <= 7).length;
    const held = rows.filter((row) => row.legalHold).length;
    return {
      columns: [
        col("requestNo", "رقم الطلب", "Request No"),
        col("requestType", "نوع الطلب", "Request type"),
        col("subjectType", "نوع صاحب البيانات", "Subject type"),
        col("subjectEmail", "البريد", "Email"),
        col("status", "الحالة", "Status", "status"),
        col("legalHold", "حجز قانوني", "Legal hold"),
        col("receivedAt", "الاستلام", "Received at", "date"),
        col("verifiedAt", "التحقق", "Verified at", "date"),
        col("dueAt", "الاستحقاق", "Due at", "date"),
        col("fulfilledAt", "الإتمام", "Fulfilled at", "date"),
        col("slaDaysRemaining", "أيام متبقية", "SLA days left", "qty"),
        col("slaBand", "نطاق التقادم", "Aging band", "status"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.requestId,
        values: {
          requestNo: row.requestNo,
          requestType: row.requestType,
          subjectType: row.subjectType,
          subjectEmail: row.subjectEmail ?? "—",
          status: row.status,
          legalHold: row.legalHold ? "YES" : "NO",
          receivedAt: row.receivedAt.slice(0, 19).replace("T", " "),
          verifiedAt: row.verifiedAt === null ? "—" : row.verifiedAt.slice(0, 19).replace("T", " "),
          dueAt: row.dueAt === null ? "—" : row.dueAt.slice(0, 19).replace("T", " "),
          fulfilledAt: row.fulfilledAt === null ? "—" : row.fulfilledAt.slice(0, 19).replace("T", " "),
          slaDaysRemaining: row.slaDaysRemaining === null ? "—" : String(row.slaDaysRemaining),
          slaBand: row.slaBand,
        },
      })),
      totals: [
        {
          id: "requests",
          kind: "sum",
          label: bilingual(
            `طلبات: ${rows.length} · متأخرة: ${overdue} · مستحقة خلال ٧ أيام: ${dueSoon} · بحجز قانوني: ${held}`,
            `requests: ${rows.length} · overdue: ${overdue} · due within 7 days: ${dueSoon} · legal-held: ${held}`,
          ),
          amount: String(rows.length),
        },
      ],
      assertionResults: [slaClockResult(rows)],
      notes: [
        bilingual(
          "نطاق التقادم يُطوى داخل الاستعلام على ساعة قاعدة البيانات نفسها من تاريخ الاستحقاق الذي سجله السجل (قانون خانة البيانات)؛ حزم الأدلة (أثر التصدير · أدلة الإخفاء) لا تُختار أبداً — عارض اللوحة يملك عرضها",
          "The aging band folds inside the SQL at the database's own clock from the due date the register itself recorded (the DATA-SLOT law); the evidence payloads (the export artifact · the anonymization evidence) are never selected — the board's own viewer owns their rendering",
        ),
      ],
    };
  },
});
