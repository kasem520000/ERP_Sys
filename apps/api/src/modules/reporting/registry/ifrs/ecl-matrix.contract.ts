import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import {
  ISO_DATE,
  LOCALE,
  assertDecl,
  bilingual,
  col,
  defineReport,
  moneyCol,
  source,
} from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19) · `ifrs.ecl-matrix` —
 * the IFRS 9 provision matrix: the module's own BR-113 worksheet read
 * (the EclService.previewMatrix at the as-of anchor — the D-13
 * SQL-side aging fold × the evidenced rates, ZERO journals, the
 * tenant's own honest worksheet) rendered beside the COMPLETED runs'
 * own matrix snapshots (every rate's citation riding — the BR-113
 * trail). Never a second aging derivation, never a re-computed matrix.
 *
 * THE MISSING-EVIDENCE LAW (the BR-113 disclosure): a bucket carrying
 * aging exposure without its evidenced rate renders as its own honest
 * MISSING_RATE row — the worksheet never fabricates a rate, the export
 * discloses the gap.
 *
 * Permission `ifrs.disclosures.read` (the 0253-seeded key, matrix
 * §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new key).
 */

/** The D-13 closed bucket vocabulary — the ar.aging machinery's OWN
 * five buckets VERBATIM (0252 §1's ck_ecl_rates_bucket_values). */
const ECL_BUCKETS: readonly string[] = ["not_due", "1_30", "31_60", "61_90", "90_plus"];

const ECL_BUCKET_VOCABULARY = assertDecl(
  "ifrs.ecl-bucket-vocabulary",
  "Every rendered bucket sits in the D-13 closed five (not_due/1_30/31_60/61_90/90_plus) — the ar.aging machinery's own buckets VERBATIM, the 0252 CHECK re-proven over the read (never a second aging derivation)",
  "فئة عمر خارج المفردات المغلقة الخمس (قانون D-13) — التصدير محجوب",
  "An aging bucket outside the D-13 closed five — export blocked",
);

function eclBucketVocabularyResult(
  rows: readonly { readonly bucket: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (!ECL_BUCKETS.includes(row.bucket)) {
      offenders.push(row.bucket);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.ecl-bucket-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `فئات خارج المفردات المغلقة: ${offenders.join("، ")}`,
          `Buckets outside the closed vocabulary: ${offenders.join(", ")}`,
        ),
  };
}

const ECL_CITATION_LAW = assertDecl(
  "ifrs.ecl-citation-law",
  "Every RATED worksheet row + every run-snapshot row carries a non-empty rate citation — the BR-113 worksheet law re-proven over the read (no rate without its cited source)",
  "معدل بلا دليله المصدر (قانون ورقة العمل BR-113) — التصدير محجوب",
  "A rate without its cited source (the BR-113 worksheet law) — export blocked",
);

function eclCitationResult(
  worksheetRated: readonly { readonly rateEvidence: string }[],
  snapshotBuckets: readonly { readonly rateEvidence: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of worksheetRated) {
    if (row.rateEvidence.trim().length === 0) {
      offenders.push("worksheet");
    }
  }
  for (const row of snapshotBuckets) {
    if (row.rateEvidence.trim().length === 0) {
      offenders.push("snapshot");
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.ecl-citation-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          "صفوف معدلات بلا استشهاد المصدر",
          "Rate rows without their source citation",
        ),
  };
}

export const ifrsEclMatrixContract = defineReport({
  id: "ifrs.ecl-matrix",
  version: 1,
  title: bilingual("مصفوفة خسائر الائتمان المتوقعة", "ECL Provision Matrix"),
  category: "ifrs",
  description: bilingual(
    "مصفوفة المخصص لخسائر الائتمان المتوقعة لمعيار IFRS 9 عند تاريخ مرجعي: ورقة العمل نفسها (قراءة EclService.previewMatrix — طية أعمار الذمم جانب الاستعلام × المعدلات الموثقة بالدليل، صفر قيود) مع كل فئة عمر مكشوفة بلا معدل موثق تُعرض بصفها الصادق المفقود؛ وبجانبها لقطات المصفوفة المسجلة للتشغيلات المكتملة، كل معدل باستشهاده (أثر BR-113) — لا اشتقاق أعمار ثانياً ولا مصفوفة معاد احتسابها",
    "The IFRS 9 ECL provision matrix at an as-of anchor: the worksheet itself (the EclService.previewMatrix read — the SQL-side aging fold × the evidenced rates, zero journals) with every exposed bucket without its evidenced rate rendered as its own honest MISSING_RATE row; beside it the COMPLETED runs' recorded matrix snapshots, every rate carrying its citation (the BR-113 trail) — never a second aging derivation, never a re-computed matrix",
  ),
  parameters: z.object({
    asOf: ISO_DATE,
    locale: LOCALE,
  }),
  requiredPermission: "ifrs.disclosures.read",
  dataSources: [
    source(
      "ifrs_ecl",
      "IfrsDisclosureQueriesService.eclMatrix (the module's own EclService.previewMatrix — the BR-113 worksheet: the D-13 SQL-side aging fold × the effective evidenced rates + the missing-evidence list + the standing/projected delta, zero journals — + EclService.listRuns: the COMPLETED runs' own matrix snapshots with every rate's citation; the DATA-SLOT law, never a second aging derivation)",
      [
        "ecl_rates",
        "ecl_runs",
        "partner_subledger_entries",
        "journal_lines",
        "sales_invoices",
        "credit_notes",
        "treasury_allocations",
      ],
      "سجل المعدلات الموثقة وسجل التشغيلات مع طية أعمار الذمم الجانبية في الاستعلام",
      "The evidenced-rate register + the run ledger with the SQL-side aging fold",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "required" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["section"],
    measures: [
      { id: "exposure", kind: "sum", source: "ecl_runs.matrix_snapshot" },
      { id: "allowance", kind: "derived" },
    ],
    sorting: [{ by: "bucket", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "as-of", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [ECL_BUCKET_VOCABULARY, ECL_CITATION_LAW],
  run: async (_ctx, params) => {
    const { ifrsDisclosureQueries } = reportingServices();
    const read = await ifrsDisclosureQueries.eclMatrix(params.asOf!);

    // The worksheet rows — the rated buckets (exposure × rate ×
    // citation × allowance) + the honest MISSING_RATE rows for the
    // exposed buckets without their evidenced rate.
    const ratedRows = read.preview.rows.map((row) => ({
      key: `worksheet:${row.bucket}`,
      groupKey: "worksheet",
      values: {
        kind: "RATED",
        runCode: null,
        asOf: params.asOf!,
        bucket: row.bucket,
        exposure: row.exposure,
        lossRate: row.lossRate,
        rateEvidence: row.rateEvidence,
        allowance: row.allowance,
      },
    }));
    // The exposed-but-unrated buckets: rendered honestly with the
    // D-13 fold's own exposure — never a fabricated rate.
    const missingRows = read.preview.missingEvidence.map((missing) => ({
      key: `worksheet:${missing.bucket}`,
      groupKey: "worksheet",
      values: {
        kind: "MISSING_RATE",
        runCode: null,
        asOf: params.asOf!,
        bucket: missing.bucket,
        exposure: missing.exposure,
        lossRate: null,
        rateEvidence: null,
        allowance: null,
      },
    }));

    // The COMPLETED runs' matrix snapshots — every rate's citation
    // riding (the BR-113 trail).
    const snapshotRows = read.runs.flatMap((run) =>
      (run.matrixSnapshot.buckets ?? []).map((bucket) => ({
        key: `run:${run.id}:${bucket.bucket}`,
        groupKey: "runs",
        values: {
          kind: "SNAPSHOT",
          runCode: run.code,
          asOf: run.asOf,
          bucket: bucket.bucket,
          exposure: bucket.exposure,
          lossRate: bucket.lossRate,
          rateEvidence: bucket.rateEvidence,
          allowance: bucket.allowance,
        },
      })),
    );

    const allRows = [...ratedRows, ...missingRows, ...snapshotRows];

    return {
      columns: [
        col("kind", "الصف", "Kind"),
        col("runCode", "رمز التشغيلة", "Run code"),
        col("asOf", "التاريخ المرجعي", "As of", "date"),
        col("bucket", "فئة العمر", "Aging bucket"),
        moneyCol("exposure", "التعرض", "Exposure"),
        col("lossRate", "المعدل الموثق", "Evidenced rate"),
        col("rateEvidence", "دليل المعدل", "Rate citation"),
        moneyCol("allowance", "المخصص", "Allowance"),
      ],
      groups: [
        {
          key: "worksheet",
          label: bilingual(
            "ورقة العمل عند التاريخ المرجعي (قراءة بلا قيود)",
            "The worksheet at the as-of anchor (a read, zero journals)",
          ),
        },
        {
          key: "runs",
          label: bilingual(
            "لقطات المصفوفة المسجلة (التشغيلات المكتملة)",
            "The recorded matrix snapshots (the COMPLETED runs)",
          ),
        },
      ],
      rows: allRows,
      totals: [
        {
          id: "projected-total-allowance",
          label: bilingual("إجمالي المخصص المحتسب", "The projected total allowance"),
          amount: read.preview.totalAllowance,
          kind: "sum",
        },
        {
          id: "standing-allowance",
          label: bilingual("المخصص القائم", "The standing allowance"),
          amount: read.preview.standingAllowance,
          kind: "sum",
        },
        {
          id: "projected-delta",
          label: bilingual(
            "الفرق المحتسب عن القائم (التكلفة أو التحرير المحتمل)",
            "The projected delta vs the standing (the charge or the release)",
          ),
          amount: read.preview.projectedDelta,
          kind: "sum",
        },
        {
          id: "missing-evidence-count",
          label: bilingual(
            "فئات مكشوفة بلا معدل موثق (BR-113)",
            "Exposed buckets without an evidenced rate (BR-113)",
          ),
          amount: String(read.preview.missingEvidence.length),
          kind: "sum",
        },
      ],
      assertionResults: [
        eclBucketVocabularyResult(allRows.map((row) => ({ bucket: row.values.bucket as string }))),
        eclCitationResult(ratedRows.map((row) => ({ rateEvidence: row.values.rateEvidence as string })), snapshotRows.map((row) => ({ rateEvidence: row.values.rateEvidence as string }))),
      ],
      notes: [
        bilingual(
          "الفئة المكشوفة بلا معدل موثق تُعرض بصفها الصادق المفقود — ورقة العمل لا تختلق معدلاً أبداً، والتشغيلة ترفض الترحيل كلياً بلا المعدل الموثق (قانون BR-113 عند المحرك نفسه، المفصح عنه هنا عند العرض)",
          "An exposed bucket without its evidenced rate renders as its own honest MISSING_RATE row — the worksheet never fabricates a rate, and the run refuses to post without it at all (the BR-113 law at the engine itself, disclosed here at render)",
        ),
        bilingual(
          "المعدلات الخمس هي فئات آلة أعمار الذمم نفسها حرفياً (≤0 غير مستحق · ≤30 · ≤60 · ≤90 · ما عداه) — المصفوفة تستهلك الفئات ولا تشتقها ثانية (قانون D-13)",
          "The five buckets are the ar.aging machinery's own VERBATIM (≤0 not due · ≤30 · ≤60 · ≤90 · else 90+) — the matrix consumes the buckets, never re-derives them (the D-13 law)",
        ),
      ],
    };
  },
});
