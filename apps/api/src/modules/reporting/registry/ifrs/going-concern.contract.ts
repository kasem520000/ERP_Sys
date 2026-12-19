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
 * PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19) ·
 * `ifrs.going-concern` — the IAS 1 going-concern assessment summary:
 * the register's own walk (the module's own
 * GoingConcernService.listAssessments read — every assessment's code,
 * the fiscal-period brief joined from the register's own row, the
 * conclusion ladder, the indicator checklist's own present/total
 * counts, the evidence-attachment count, the D-16 disclosure draft,
 * the risk-register link, the status, the assessed-at stamp) — the
 * disclosure surface the period close's own checklist rides.
 *
 * THE D-16 DISCLOSURE-SHAPE LAW (0251's own CHECK): every
 * MATERIAL_UNCERTAINTY conclusion carries its authored disclosure
 * draft — re-proven over the rendered rows (a material uncertainty
 * never renders without its draft).
 *
 * Permission `ifrs.disclosures.read` (the 0253-seeded key, matrix
 * §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new key).
 */

/** The 0251 closed vocabularies
 * (ck_going_concern_assessments_conclusion_values +
 * ck_going_concern_assessments_status_values). */
const GC_CONCLUSIONS: readonly string[] = ["GOING_CONCERN", "MATERIAL_UNCERTAINTY"];
const GC_STATUSES: readonly string[] = ["DRAFT", "COMPLETED", "RETIRED"];

const GC_CONCLUSION_VOCABULARY = assertDecl(
  "ifrs.gc-conclusion-vocabulary",
  "Every rendered assessment's conclusion sits in the 0251 closed ladder (GOING_CONCERN/MATERIAL_UNCERTAINTY) and its status in the closed ladder (DRAFT/COMPLETED/RETIRED) — the register's own CHECK domains re-proven over the read",
  "تقييم استمرارية خارج المفردات المغلقة للخلاصة أو الحالة (0251) — التصدير محجوب",
  "A going-concern assessment outside the 0251 closed conclusion/status vocabulary — export blocked",
);

function gcConclusionVocabularyResult(
  rows: readonly { readonly conclusion: string; readonly status: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (!GC_CONCLUSIONS.includes(row.conclusion) || !GC_STATUSES.includes(row.status)) {
      offenders.push(`${row.conclusion}/${row.status}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.gc-conclusion-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `تقييمات تخالف المفردات المغلقة: ${offenders.join("، ")}`,
          `Assessments violating the closed vocabulary: ${offenders.join(", ")}`,
        ),
  };
}

const GC_DISCLOSURE_SHAPE = assertDecl(
  "ifrs.gc-disclosure-shape",
  "Every rendered MATERIAL_UNCERTAINTY assessment carries its authored disclosure draft — the 0251 ck_going_concern_assessments_disclosure_shape CHECK re-proven over the read (a material uncertainty never renders without its draft)",
  "عدم يقين جوهري بلا مسودة إفصاح — التصدير محجوب",
  "A material-uncertainty conclusion without its disclosure draft — export blocked",
);

function gcDisclosureShapeResult(
  rows: readonly { readonly conclusion: string; readonly disclosureDraft: string | null }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (row.conclusion === "MATERIAL_UNCERTAINTY" && (row.disclosureDraft ?? "").trim().length === 0) {
      offenders.push(row.conclusion);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.gc-disclosure-shape",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          "عدم يقين جوهري بلا مسودة إفصاح مؤلفة",
          "A material uncertainty without its authored disclosure draft",
        ),
  };
}

export const ifrsGoingConcernContract = defineReport({
  id: "ifrs.going-concern",
  version: 1,
  title: bilingual("تقييم الاستمرارية", "Going-Concern Assessment"),
  category: "ifrs",
  description: bilingual(
    "ملخص تقييمات الاستمرارية لمعيار IAS 1 خلال الفترة: مسير السجل نفسه (كل تقييم برمزه ونبذة الفترة المحاسبية من سجل الفترات نفسه وخلاصته ومؤشراته المسجلة بعددها الحاضر والكلي وعدد مرفقات الأدلة ومسودة الإفصاح المؤلفة وربط سجل المخاطر وحالته) — كل عدم يقين جوهري يحمل مسودته المؤلفة (قانون الشكل 0251 المعاد إثباته على الصفوف المعروضة)",
    "The IAS 1 going-concern assessment summary over the period: the register's own walk (every assessment with its code, the fiscal-period brief from the periods register's own row, its conclusion, its recorded indicators' present/total counts, the evidence-attachment count, the authored disclosure draft, the risk-register link, the status) — every MATERIAL_UNCERTAINTY conclusion carries its authored draft (the 0251 shape law re-proven over the rendered rows)",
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
      "ifrs_going_concern",
      "IfrsDisclosureQueriesService.goingConcernSummary (the module's own GoingConcernService.listAssessments walk — the assessment register's own rows, created_at in-window, with the fiscal_periods brief joined from the register's own row; the indicator + evidence counts folded from the checklist/evidence jsonb's own items — the DATA-SLOT law, zero parallel computation)",
      ["going_concern_assessments", "fiscal_periods"],
      "سجل تقييمات الاستمرارية مع نبذة الفترة المحاسبية",
      "The going-concern assessment register with the fiscal-period brief",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["conclusion"],
    measures: [{ id: "assessments", kind: "count", source: "going_concern_assessments" }],
    sorting: [{ by: "createdAt", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [GC_CONCLUSION_VOCABULARY, GC_DISCLOSURE_SHAPE],
  run: async (_ctx, params) => {
    const { ifrsDisclosureQueries } = reportingServices();
    const assessments = await ifrsDisclosureQueries.goingConcernSummary({
      dateFrom: params.dateFrom!,
      dateTo: params.dateTo!,
    });

    const materialUncertaintyCount = assessments.filter(
      (row) => row.conclusion === "MATERIAL_UNCERTAINTY",
    ).length;

    return {
      columns: [
        col("code", "رمز التقييم", "Assessment code"),
        col("periodName", "الفترة المحاسبية", "Fiscal period"),
        col("conclusion", "الخلاصة", "Conclusion"),
        qtyCol("indicatorsPresent", "المؤشرات الحاضرة", "Indicators present"),
        qtyCol("indicatorsTotal", "المؤشرات المسجلة", "Indicators recorded"),
        qtyCol("evidenceCount", "مرفقات الأدلة", "Evidence attachments"),
        col("disclosureDraft", "مسودة الإفصاح", "Disclosure draft"),
        col("riskRegisterLink", "ربط سجل المخاطر", "Risk-register link"),
        col("status", "الحالة", "Status"),
        col("assessedAt", "تاريخ التقييم", "Assessed at", "date"),
      ],
      groups: GC_CONCLUSIONS.map((conclusion) => ({
        key: conclusion,
        label: bilingual(conclusion, conclusion),
      })),
      rows: assessments.map((row) => ({
        key: row.id,
        groupKey: row.conclusion,
        values: {
          code: row.code,
          periodName: row.periodName,
          conclusion: row.conclusion,
          indicatorsPresent: row.indicatorsPresent,
          indicatorsTotal: row.indicatorsTotal,
          evidenceCount: row.evidenceCount,
          disclosureDraft: row.disclosureDraft,
          riskRegisterLink: row.riskRegisterLink,
          status: row.status,
          assessedAt: row.createdAt.slice(0, 10),
        },
      })),
      totals: [
        {
          id: "assessments-count",
          label: bilingual("عدد التقييمات المعروضة", "Assessments rendered"),
          amount: String(assessments.length),
          kind: "sum",
        },
        {
          id: "material-uncertainty-count",
          label: bilingual("عدم اليقين الجوهري", "Material uncertainties"),
          amount: String(materialUncertaintyCount),
          kind: "sum",
        },
      ],
      assertionResults: [
        gcConclusionVocabularyResult(assessments),
        gcDisclosureShapeResult(assessments),
      ],
      notes: [
        bilingual(
          "مسودة الإفصاح محتوى مؤلف بيد الإدارة وليست نصاً مولداً — التقييم ذو عدم اليقين الجوهري يرفض البناء أصلاً بلا مسودة (قانون D-16 عند الفعل، ومعاد إثباته عند العرض)",
          "The disclosure draft is management's authored content, never a generated text — the MATERIAL_UNCERTAINTY assessment refuses authoring without one (the D-16 law at the act, re-proven at render)",
        ),
      ],
    };
  },
});
