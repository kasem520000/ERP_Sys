import { z } from "zod";

import { Decimal } from "@erp/domain-core";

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
 * PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19) ·
 * `ifrs.impairment-summary` — the IAS 36 impairment summary: the
 * append-only result-row ledger's own walk (the module's own
 * ImpairmentService.listTests read — every test's code, type
 * ASSET/CGU/GOODWILL, the target brief joined from the asset/CGU
 * registers' own rows, the carrying + recoverable amounts, the loss +
 * the reversal, the status, the tested-at stamp), with the losses +
 * the reversals Decimal-folded at render — the disclosure pack's
 * impairment summary.
 *
 * THE REGISTER LAW (D-03): a test row is a fact once written — the
 * summary renders the ledger VERBATIM, never a re-computed recoverable
 * (the re-test is a NEW row; the register's own figures stand).
 *
 * Permission `ifrs.disclosures.read` (the 0253-seeded key, matrix
 * §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new key).
 */

/** The 0250 closed vocabularies (ck_impairment_tests_type_values +
 * ck_impairment_tests_status_values). */
const IMPAIRMENT_TEST_TYPES: readonly string[] = ["ASSET", "CGU", "GOODWILL"];
const IMPAIRMENT_TEST_STATUSES: readonly string[] = ["DRAFT", "IN_PROGRESS", "COMPLETED"];

const IMPAIRMENT_VOCABULARY = assertDecl(
  "ifrs.impairment-vocabulary",
  "Every rendered test's type sits in the 0250 closed set (ASSET/CGU/GOODWILL) and its status in the closed set (DRAFT/IN_PROGRESS/COMPLETED) — the register's own CHECK domains re-proven over the read",
  "اختبار هبوط خارج المفردات المغلقة للنوع أو الحالة (0250) — التصدير محجوب",
  "An impairment test outside the 0250 closed type/status vocabulary — export blocked",
);

function impairmentVocabularyResult(
  rows: readonly { readonly testType: string; readonly status: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (!IMPAIRMENT_TEST_TYPES.includes(row.testType) || !IMPAIRMENT_TEST_STATUSES.includes(row.status)) {
      offenders.push(`${row.testType}/${row.status}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.impairment-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `اختبارات تخالف المفردات المغلقة: ${offenders.join("، ")}`,
          `Tests violating the closed vocabulary: ${offenders.join(", ")}`,
        ),
  };
}

const IMPAIRMENT_AMOUNTS_NONNEGATIVE = assertDecl(
  "ifrs.impairment-amounts-nonnegative",
  "Every rendered test's carrying, impairment, and reversal amounts are non-negative — the 0250 ck_impairment_tests_amounts_nonnegative CHECK re-proven over the read",
  "مبالغ سالبة في سجل اختبارات الهبوط — التصدير محجوب",
  "Negative amounts on the impairment-test register — export blocked",
);

function impairmentAmountsResult(
  rows: readonly {
    readonly carryingAmount: string;
    readonly impairmentAmount: string;
    readonly reversalAmount: string;
  }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (
      new Decimal(row.carryingAmount).isNegative() ||
      new Decimal(row.impairmentAmount).isNegative() ||
      new Decimal(row.reversalAmount).isNegative()
    ) {
      offenders.push(`${row.carryingAmount}/${row.impairmentAmount}/${row.reversalAmount}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.impairment-amounts-nonnegative",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `مبالغ سالبة: ${offenders.join("، ")}`,
          `Negative amounts: ${offenders.join(", ")}`,
        ),
  };
}

export const ifrsImpairmentSummaryContract = defineReport({
  id: "ifrs.impairment-summary",
  version: 1,
  title: bilingual("ملخص الهبوط في القيمة", "Impairment Summary"),
  category: "ifrs",
  description: bilingual(
    "ملخص الهبوط في القيمة لمعيار IAS 36 خلال الفترة: مسير سجل نتائج الاختبارات الملحق فقط (اختبارات الأصول ووحدات توليد النقد والشهرة، مع نبذة الهدف من سجلات الأصول ووحدات توليد النقد نفسها، والمبلغ الدفتري والمبلغ القابل للاسترداد والخسارة والتراجع والحالة) — الخسائر والتراجعات مطوية بالعشري الدقيق عند العرض؛ الصف حقيقة بعد الكتابة، والمبلغ القابل للاسترداد المسجل هو المعروض أبداً وليس معاداً احتسابه",
    "The IAS 36 impairment summary over the period: the append-only result-row ledger's own walk (the ASSET/CGU/GOODWILL tests with the target brief joined from the asset/CGU registers' own rows, the carrying + recoverable amounts, the loss + the reversal, the status) — the losses + the reversals Decimal-folded at render; a row is a fact once written, the recorded recoverable stands, never re-computed",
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
      "ifrs_impairment",
      "IfrsDisclosureQueriesService.impairmentSummary (the module's own ImpairmentService.listTests walk — the append-only result-row ledger's own rows, created_at in-window, with the cgus/assets target briefs joined from the registers' own rows; the losses + the reversals folded at render with Decimal — the DATA-SLOT law, zero parallel computation)",
      ["impairment_tests", "cgus", "assets"],
      "سجل نتائج اختبارات الهبوط مع نبذة الهدف من سجلات الأصول والوحدات",
      "The impairment result-row ledger with the target briefs from the asset + CGU registers",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["testType"],
    measures: [
      { id: "impairmentAmount", kind: "sum", source: "impairment_tests.impairment_amount" },
      { id: "reversalAmount", kind: "sum", source: "impairment_tests.reversal_amount" },
    ],
    sorting: [{ by: "createdAt", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [IMPAIRMENT_VOCABULARY, IMPAIRMENT_AMOUNTS_NONNEGATIVE],
  run: async (_ctx, params) => {
    const { ifrsDisclosureQueries } = reportingServices();
    const tests = await ifrsDisclosureQueries.impairmentSummary({
      dateFrom: params.dateFrom!,
      dateTo: params.dateTo!,
    });

    // The Decimal folds — JS floats never touch a money fold (the
    // W-185 scale-honesty law).
    const lossFold = tests
      .reduce((sum, row) => sum.plus(new Decimal(row.impairmentAmount)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const reversalFold = tests
      .reduce((sum, row) => sum.plus(new Decimal(row.reversalAmount)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const netFold = new Decimal(lossFold).minus(new Decimal(reversalFold))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);

    return {
      columns: [
        col("code", "رمز الاختبار", "Test code"),
        col("testType", "نوع الاختبار", "Test type"),
        col("targetCode", "نبذة الهدف", "Target brief"),
        moneyCol("carryingAmount", "المبلغ الدفتري", "Carrying amount"),
        moneyCol("recoverableAmount", "المبلغ القابل للاسترداد", "Recoverable amount"),
        moneyCol("fvlctsAmount", "القيمة العادلة ناقص تكاليف البيع", "FVLCTS"),
        moneyCol("viuAmount", "القيمة الاستخدامية", "Value in use"),
        moneyCol("impairmentAmount", "خسارة الهبوط", "Impairment loss"),
        moneyCol("reversalAmount", "تراجع الهبوط", "Reversal"),
        col("status", "الحالة", "Status"),
        col("testedAt", "تاريخ الاختبار", "Tested at", "date"),
      ],
      groups: IMPAIRMENT_TEST_TYPES.map((type) => ({
        key: type,
        label: bilingual(type, type),
      })),
      rows: tests.map((row) => ({
        key: row.id,
        groupKey: row.testType,
        values: {
          code: row.code,
          testType: row.testType,
          targetCode: row.targetCode,
          carryingAmount: row.carryingAmount,
          recoverableAmount: row.recoverableAmount,
          fvlctsAmount: row.fvlctsAmount,
          viuAmount: row.viuAmount,
          impairmentAmount: row.impairmentAmount,
          reversalAmount: row.reversalAmount,
          status: row.status,
          testedAt: row.createdAt.slice(0, 10),
        },
      })),
      totals: [
        {
          id: "tests-count",
          label: bilingual("عدد الاختبارات المعروضة", "Tests rendered"),
          amount: String(tests.length),
          kind: "sum",
        },
        {
          id: "impairment-loss-total",
          label: bilingual("مجموع خسائر الهبوط", "Impairment losses grand total"),
          amount: lossFold,
          kind: "sum",
        },
        {
          id: "reversal-total",
          label: bilingual("مجموع تراجعات الهبوط", "Reversals grand total"),
          amount: reversalFold,
          kind: "sum",
        },
        {
          id: "net-impairment-total",
          label: bilingual("صافي الهبوط (الخسائر ناقص التراجعات)", "Net impairment (losses − reversals)"),
          amount: netFold,
          kind: "sum",
        },
      ],
      assertionResults: [impairmentVocabularyResult(tests), impairmentAmountsResult(tests)],
      notes: [
        bilingual(
          "سجل النتائج ملحق فقط — الصف حقيقة بعد الكتابة، وإعادة الاختبار صف جديد أبداً؛ الملخص يعرض أرقام السجل نفسه، والمبلغ القابل للاسترداد المسجل هو المعروض، وليس معاداً احتسابه (قانون D-03)",
          "The result-row ledger is append-only — a row is a fact once written, the re-test a NEW row; the summary renders the register's own figures, the recorded recoverable standing, never re-computed (the D-03 law)",
        ),
      ],
    };
  },
});
