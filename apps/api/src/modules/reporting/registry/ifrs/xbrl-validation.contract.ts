import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import {
  ISO_DATE,
  LOCALE,
  assertDecl,
  bilingual,
  col,
  defineReport,
  qtyCol,
  source,
} from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20) ·
 * `ifrs.xbrl.validation` — the structured-reporting validation-report
 * board: the W-311 append-only tagged-fact run ledger's own walk at
 * the created_at axis (every run's code, statement key, taxonomy, the
 * frozen validation report's own counts — the fact/tagged/unmapped/
 * failing figures, the run's own record never a live re-fold — + the
 * export-gate status, the 0264 §2 CHECK's own shape: COMPLETED ⇔ zero
 * unmapped + zero failing; a REFUSED row carries its failure counts,
 * never a silent partial export) BESIDE the export postures (the
 * LATEST in-window run per statement — the tenant's current posture
 * per the D-09/BR-116 export law: the unmapped/failing facts block
 * the export with typed errors).
 *
 * THE EXPORT-GATE LAW (0264 §2's own CHECK re-proven at render): every
 * rendered run's status equals the pure gate's own verdict over its
 * counts — COMPLETED ⇔ zero unmapped + zero failing; REFUSED
 * otherwise (the CHECK's own algebra, re-proven over the rendered
 * rows).
 *
 * THE STATEMENT VOCABULARY (the W-311 closed set): every rendered
 * statement key sits in the closed XBRL statement set
 * (financial.income-statement · financial.balance-sheet ·
 * financial.cash-flow) — the shipped statement engine's own contract
 * set re-proven over the read.
 *
 * Permission `ifrs.disclosures.read` (the 0253-seeded key, matrix
 * §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new key).
 */

const XBRL_STATEMENT_KEYS: readonly string[] = [
  "financial.income-statement",
  "financial.balance-sheet",
  "financial.cash-flow",
];

const XBRL_EXPORT_GATE_LAW = assertDecl(
  "ifrs.xbrl-export-gate-law",
  "Every rendered run's status equals the pure export gate's own verdict over its counts (COMPLETED ⇔ zero unmapped + zero failing; REFUSED otherwise) — the 0264 §2 CHECK's own algebra re-proven over the rendered rows",
  "حالة تشغيلة لا تطابق قانون بوابة التصدير (المكتملة ⇔ صفر غير مربوطة وصفر فاشلة) — التصدير محجوب",
  "A run's status does not obey the export-gate law (COMPLETED ⇔ zero unmapped + zero failing) — export blocked",
);

function xbrlExportGateResult(
  rows: readonly {
    readonly code: string;
    readonly status: string;
    readonly unmappedCount: number;
    readonly failedCount: number;
  }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    const expected = row.unmappedCount === 0 && row.failedCount === 0 ? "COMPLETED" : "REFUSED";
    if (row.status !== expected) {
      offenders.push(`${row.code}:${row.status}!=${expected}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.xbrl-export-gate-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `تشغيلات تخالف قانون البوابة: ${offenders.join("، ")}`,
          `Runs violating the gate law: ${offenders.join(", ")}`,
        ),
  };
}

const XBRL_STATEMENT_VOCABULARY = assertDecl(
  "ifrs.xbrl-statement-vocabulary",
  "Every rendered statement key sits in the closed XBRL statement set (financial.income-statement · financial.balance-sheet · financial.cash-flow) — the shipped statement engine's own contract set re-proven over the read",
  "قائمة مالية خارج مجموعة القوائم المغلقة — التصدير محجوب",
  "A statement key outside the closed XBRL statement set — export blocked",
);

function xbrlStatementVocabularyResult(
  rows: readonly { readonly statementKey: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (!XBRL_STATEMENT_KEYS.includes(row.statementKey)) {
      offenders.push(row.statementKey);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.xbrl-statement-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `قوائم تخالف المجموعة المغلقة: ${offenders.join("، ")}`,
          `Statements violating the closed set: ${offenders.join(", ")}`,
        ),
  };
}

export const ifrsXbrlValidationContract = defineReport({
  id: "ifrs.xbrl.validation",
  version: 1,
  title: bilingual(
    "لوحة تحقق التقارير المهيكلة (XBRL)",
    "Structured-Reporting Validation Board (XBRL)",
  ),
  category: "ifrs",
  plane: "tenant",
  description: bilingual(
    "لوحة تقارير التحقق للتقارير المهيكلة خلال الفترة: مسير سجل التشغيلات الملحق فقط (كل تشغيلة برمزها ومفتاح قائمتها وصنف التصنيف وأعداد تقرير التحقق المجمد نفسه — الوقائع والمربوطة وغير المربوطة والفاشلة، سجل التشغيلة لا طية حية — وحالة بوابة التصدير: المكتملة ⇔ صفر غير مربوطة وصفر فاشلة) إلى جانب أوضاع التصدير (آخر تشغيلة داخل الفترة لكل قائمة — الوضع الحالي للمستأجر: المكتملة تصدر والرافضة تحمل أعداد إخفاقها لأن الوقائع غير المربوطة أو الفاشلة تحجب التصدير بأخطاء مصنفة)",
    "The structured-reporting validation board over the period: the append-only run ledger's own walk (every run with its code, its statement key, its taxonomy, its frozen validation report's own counts — the facts, the tagged, the unmapped, the failing; the run's own record, never a live re-fold — + the export-gate status: COMPLETED ⇔ zero unmapped + zero failing) BESIDE the export postures (the latest in-window run per statement — the tenant's current posture: a COMPLETED run exports, a REFUSED one carries its failure counts, because the unmapped or failing facts block the export with typed errors)",
  ),
  parameters: z
    .object({
      dateFrom: ISO_DATE,
      dateTo: ISO_DATE,
      locale: LOCALE,
    })
    .refine((params) => params.dateTo >= params.dateFrom, {
      message: "dateTo must be on or after dateFrom (the inclusive period law)",
    }),
  requiredPermission: "ifrs.disclosures.read",
  dataSources: [
    source(
      "ifrs_xbrl",
      "IfrsOwnershipDisclosureQueriesService.xbrlValidation (the W-311 layer's own walk: XbrlService.runBoard's own append-only ledger at the created_at axis with the frozen validation reports' own counts + the export postures folded as the latest in-window run per statement — the DATA-SLOT law, zero parallel computation)",
      ["xbrl_mappings", "xbrl_tagged_facts_runs"],
      "سجل تشغيلات الوقائع المربوطة مع أوضاع التصدير",
      "The tagged-fact run ledger with the export postures",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["statementKey"],
    measures: [{ id: "facts", kind: "count", source: "xbrl_tagged_facts_runs" }],
    sorting: [{ by: "createdAt", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [XBRL_EXPORT_GATE_LAW, XBRL_STATEMENT_VOCABULARY],
  run: async (_ctx, params) => {
    const { ifrsOwnershipDisclosureQueries } = reportingServices();
    const read = await ifrsOwnershipDisclosureQueries.xbrlValidation({
      dateFrom: params.dateFrom!,
      dateTo: params.dateTo!,
    });

    const completedCount = read.runs.filter((row) => row.status === "COMPLETED").length;
    const refusedCount = read.runs.filter((row) => row.status === "REFUSED").length;
    const exportableCount = read.postures.filter((row) => row.status === "COMPLETED").length;

    return {
      columns: [
        col("code", "رمز التشغيلة", "Run code"),
        col("statementKey", "القائمة المالية", "Statement"),
        col("taxonomy", "التصنيف", "Taxonomy"),
        col("status", "حالة التشغيلة", "Run status"),
        qtyCol("factCount", "عدد الوقائع", "Facts"),
        qtyCol("taggedCount", "المربوطة", "Tagged"),
        qtyCol("unmappedCount", "غير المربوطة", "Unmapped"),
        qtyCol("failedCount", "الفاشلة", "Failing"),
        col("createdAt", "تاريخ التشغيلة", "Run at", "date"),
        col("rowKind", "نوع الصف", "Row kind"),
        col("postureStatus", "وضع التصدير", "Export posture"),
      ],
      groups: [
        ...XBRL_STATEMENT_KEYS.map((key) => ({
          key,
          label: bilingual(key, key),
        })),
        {
          key: "export-postures",
          label: bilingual(
            "أوضاع التصدير (آخر تشغيلة داخل الفترة لكل قائمة)",
            "The export postures (the latest in-window run per statement)",
          ),
        },
      ],
      rows: [
        ...read.runs.map((row) => ({
          key: row.id,
          groupKey: row.statementKey,
          values: {
            code: row.code,
            statementKey: row.statementKey,
            taxonomy: row.taxonomy,
            status: row.status,
            factCount: row.factCount,
            taggedCount: row.taggedCount,
            unmappedCount: row.unmappedCount,
            failedCount: row.failedCount,
            createdAt: row.createdAt.slice(0, 10),
            rowKind: "tagging_run",
            postureStatus: null,
          },
        })),
        ...read.postures.map((posture) => ({
          key: `posture:${posture.statementKey}`,
          groupKey: "export-postures",
          values: {
            code: posture.runCode,
            statementKey: posture.statementKey,
            taxonomy: null,
            status: posture.status,
            factCount: null,
            taggedCount: null,
            unmappedCount: posture.unmappedCount,
            failedCount: posture.failedCount,
            createdAt: null,
            rowKind: "export_posture",
            postureStatus: posture.status === "COMPLETED" ? "EXPORTABLE" : "BLOCKED",
          },
        })),
      ],
      totals: [
        {
          id: "runs-count",
          label: bilingual("عدد التشغيلات المعروضة", "Runs rendered"),
          amount: String(read.runs.length),
          kind: "sum",
        },
        {
          id: "completed-runs-count",
          label: bilingual("التشغيلات المكتملة", "COMPLETED runs"),
          amount: String(completedCount),
          kind: "sum",
        },
        {
          id: "refused-runs-count",
          label: bilingual("التشغيلات الرافضة", "REFUSED runs"),
          amount: String(refusedCount),
          kind: "sum",
        },
        {
          id: "exportable-statements-count",
          label: bilingual("القوائم القابلة للتصدير", "Exportable statements"),
          amount: String(exportableCount),
          kind: "sum",
        },
      ],
      assertionResults: [
        xbrlExportGateResult(read.runs),
        xbrlStatementVocabularyResult([
          ...read.runs,
          ...read.postures.map((posture) => ({ statementKey: posture.statementKey })),
        ]),
      ],
      notes: [
        bilingual(
          "الأعداد المعرضة هي أعداد تقرير التحقق المجمد نفسه المسجل عند التشغيلة — سجلها لا طية حية؛ والتشغيلة الرافضة تحمل أعداد إخفاقها فلا تصدير جزئي صامت أبداً (قانون D-09/BR-116: الوقائع غير المربوطة أو الفاشلة تحجب التصدير بأخطاء مصنفة وبلا أي أثر)",
          "The rendered counts are the frozen validation report's own figures recorded at the run — the run's own record, never a live re-fold; a REFUSED run carries its failure counts, never a silent partial export (the D-09/BR-116 law: the unmapped or failing facts block the export with typed errors, zero residue)",
        ),
        bilingual(
          "أوضاع التصدير طية آخر تشغيلة داخل الفترة لكل قائمة — الوضع الحالي للمستأجر داخل نطاق هذا التقرير (قانون النافذة)؛ ومسير السجل الخام يُعرض بحد ٥٠٠ صف",
          "The export postures fold the latest IN-WINDOW run per statement — the tenant's current posture within this report's own window (the window law); the raw register walk renders at the disclosed 500-row cap",
        ),
      ],
    };
  },
});
