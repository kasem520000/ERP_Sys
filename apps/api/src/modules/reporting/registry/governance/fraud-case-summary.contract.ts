import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import { ISO_DATE, LOCALE, assertDecl, bilingual, col, defineReport, drill, source } from "../kit";
import { reportingServices } from "../services";
import type { FraudCaseSummaryRow } from "./governance-queries";

/**
 * PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09; REPORT_CATALOG's
 * PHASE-058 row): `governance.fraud-case-summary` — the fraud case
 * queue's own summary (the acceptance #6 evidence surface): one row per
 * case with the firing rule's own brief axes joined from the rules
 * register (ruleNo · name · severity — the rule's own recorded labels,
 * never recomputed) + the investigation status + the disposition
 * EXACTLY as the engine + the investigators recorded them + the case's
 * age at the DB's own clock (the closed row renders closed_at, never a
 * fabricated open age).
 *
 * THE 064 FENCE (carried on the surface itself): the queue renders the
 * DETERMINISTIC engine's own records — the rules substrate PHASE-064
 * builds on; no AI, no ML, no scored columns. The detail jsonb is never
 * selected — the summary axis the engine wrote renders, the evidence
 * stays in the queue's own viewer (the DATA-SLOT law).
 *
 * Permission `governance.fraud` (matrix §3.34 — the 0187-seeded key; the
 * §12 module-register reuse rule: the same key the fraud console + the
 * session-plane routes ride).
 */

const CASE_DISPOSITION_LAW = assertDecl(
  "case-disposition-law",
  "Every disposed case carries its disposition and its closed clock (the register's own CHECK, re-verified on the rendered rows), and every open case carries an open age at the DB's own clock — the closed row renders closed_at, never a fabricated open age",
  "حالة مُغلقة بلا قرار أو عمر مفتوح مُختلق — التصدير محجوب",
  "A closed case without a disposition, or a fabricated open age — export blocked",
);

function caseDispositionResult(rows: readonly FraudCaseSummaryRow[]): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (row.status === "DISPOSED") {
      if (row.disposition === null || row.closedAt === null || row.openDays !== null) {
        offenders.push(row.caseNo);
      }
    } else if (row.status !== "DISPOSED") {
      // An un-disposed case never carries a disposition (the register's
      // own ladder — disposition rides the DISPOSED terminal only).
      if (row.disposition !== null || row.closedAt !== null) {
        offenders.push(row.caseNo);
      } else if (row.openDays === null) {
        offenders.push(row.caseNo);
      }
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "case-disposition-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `حالات تخالف قانون القرار أو العمر: ${offenders.join("، ")}`,
          `Cases violating the disposition law or the age law: ${offenders.join(", ")}`,
        ),
  };
}

export const governanceFraudCaseSummaryContract = defineReport({
  id: "governance.fraud-case-summary",
  version: 1,
  title: bilingual("ملخص حالات الاحتيال", "Fraud Case Summary"),
  category: "governance",
  description: bilingual(
    "ملخص طابور حالات محرك كشف الاحتيال: لكل حالة محاور القاعدة المُطلِقة كما سجلها محرك القواعد (رقمها · اسمها · شدتها) وحالة التحقيق والقرار كما سجلهما المحققون وعمر الحالة على ساعة قاعدة البيانات نفسها (الحالة المغلقة تعرض وقت الإغلاق، لا عمراً مفتوحاً مُختلقاً) — محرك حتمي فقط (سياج 064)، لا ذكاء اصطناعي ولا تعلم آلي",
    "The fraud engine's case queue summary: per case the firing rule's own brief axes as the rules engine recorded them (its number · name · severity) + the investigation status + the disposition as the investigators recorded them + the case's age at the database's own clock (the closed row renders its closed_at, never a fabricated open age) — deterministic engine only (the 064 fence), no AI, no ML",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE,
    dateTo: ISO_DATE,
    status: z.enum(["OPEN", "INVESTIGATING", "ESCALATED", "DISPOSED"]).optional(),
    locale: LOCALE,
  }),
  requiredPermission: "governance.fraud",
  dataSources: [
    source(
      "governance",
      "GovernanceReportQueriesService.fraudCaseSummary (the case queue's own read over fraud_cases × fraud_rules — the rule briefs joined from the rules register's own labels; the detail jsonb never selected)",
      ["fraud_cases", "fraud_rules"],
      "قراءة طابور الحالات مع موجزات القواعد كما سجلها المحرك — دون أي اختيار لتفاصيل الأدلة",
      "The case queue's own read with the rule briefs as the engine recorded them — the evidence detail never selected",
    ),
  ],
  scopeRules: { dateRange: "required", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "caseCount", kind: "count" }],
    sorting: [{ by: "date", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "none", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [CASE_DISPOSITION_LAW],
  drillTargets: [
    drill(
      "caseNo",
      "/governance/fraud",
      "لوحة محرك الاحتيال",
      "The fraud engine board",
      "governance.fraud",
    ),
  ],
  run: async (_ctx, params) => {
    const { governanceQueries } = reportingServices();
    const all = await governanceQueries.fraudCaseSummary({
      from: params.dateFrom!,
      to: params.dateTo!,
    });
    // The status filter narrows (the W-128 register-ladder precedent —
    // the queue's own lifecycle, never a recomputation).
    const rows =
      params.status === undefined ? all : all.filter((row) => row.status === params.status);
    const open = rows.filter((row) => row.status === "OPEN").length;
    const investigating = rows.filter((row) => row.status === "INVESTIGATING").length;
    const escalated = rows.filter((row) => row.status === "ESCALATED").length;
    const disposed = rows.filter((row) => row.status === "DISPOSED").length;
    return {
      columns: [
        col("caseNo", "رقم الحالة", "Case No"),
        col("ruleNo", "رقم القاعدة", "Rule No"),
        col("ruleName", "القاعدة", "Rule"),
        col("ruleSeverity", "شدة القاعدة", "Severity", "status"),
        col("subjectType", "نوع الموضوع", "Subject type"),
        col("summary", "الملخص", "Summary"),
        col("status", "حالة التحقيق", "Investigation status", "status"),
        col("disposition", "القرار", "Disposition"),
        col("openDays", "أيام مفتوحة", "Open days", "qty"),
        col("openedAt", "وقت الفتح", "Opened at", "date"),
        col("closedAt", "وقت الإغلاق", "Closed at", "date"),
      ],
      groups: [],
      rows: rows.map((row) => ({
        key: row.caseId,
        values: {
          caseNo: row.caseNo,
          ruleNo: row.ruleNo,
          ruleName: row.ruleName,
          ruleSeverity: row.ruleSeverity,
          subjectType: row.subjectType,
          summary: row.summary,
          status: row.status,
          disposition: row.disposition ?? "—",
          openDays: row.openDays === null ? "—" : String(row.openDays),
          openedAt: row.openedAt.slice(0, 19).replace("T", " "),
          closedAt: row.closedAt === null ? "—" : row.closedAt.slice(0, 19).replace("T", " "),
        },
      })),
      totals: [
        {
          id: "cases",
          kind: "sum",
          label: bilingual(
            `حالات: ${rows.length} (مفتوحة: ${open} · تحت التحقيق: ${investigating} · مُتصعّدة: ${escalated} · مُقفلة: ${disposed})`,
            `cases: ${rows.length} (open: ${open} · investigating: ${investigating} · escalated: ${escalated} · disposed: ${disposed})`,
          ),
          amount: String(rows.length),
        },
      ],
      assertionResults: [caseDispositionResult(rows)],
      notes: [
        bilingual(
          "عمر الحالة يُطوى داخل الاستعلام على ساعة قاعدة البيانات نفسها (قانون الساعة)؛ تفاصيل الأدلة (detail) لا تُختار أبداً — موجز المحرك المعروض هو ما يظهر، وسياج 064 يحكم المحرك: قواعد حتمية فقط",
          "The case age folds inside the SQL at the database's own clock (the clock law); the evidence detail jsonb is never selected — the engine's own summary axis renders, and the 064 fence governs the engine: deterministic rules only",
        ),
      ],
    };
  },
});
