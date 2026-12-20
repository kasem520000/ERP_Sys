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
  qtyCol,
  source,
} from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20) ·
 * `ifrs.db-plan-position` — the IAS 19 defined-benefit position board:
 * the W-307/W-308 registers' own walk (the plan register's own rows at
 * the created_at axis, the register-walk law) with each plan's own
 * position computation (DbPlansService.planPosition VERBATIM — the
 * net-DB-liability fold over the engine's OWN journals, the
 * service-cost + net-interest split recognized in P&L since the
 * plan's first run, the OCI-style remeasurement reserve carrying
 * where the actuarial gains/losses land — NEVER P&L, the latest
 * valuation run's own trio with its as-of stamp) BESIDE the versioned
 * assumption register's own ACTIVE read (the discount rate · the
 * salary growth · the mortality-table citation · the turnover —
 * every rate sourced, D-05) + the read-only payroll EOS feed (D-16 —
 * the 029/046 registers' own data, consumed never duplicated).
 *
 * THE RECONCILIATION-DELTA LAW (the position's own algebra): every
 * rendered plan's reconciliation delta equals its net DB liability
 * minus the payroll EOS entitlement total at 4dp — the honest
 * two-sided view's own algebra re-proven over the rendered rows (a
 * disclosure, never a forced equality, never a write to the payroll
 * plane).
 *
 * THE VOCABULARY LAW (0262 §1's own CHECK): every rendered plan's
 * status sits in the closed ladder (DRAFT/ACTIVE/CLOSED/RETIRED) —
 * the register's own CHECK domain re-proven over the read.
 *
 * Permission `ifrs.disclosures.read` (the 0253-seeded key, matrix
 * §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new key).
 */

const DB_PLAN_STATUSES: readonly string[] = ["DRAFT", "ACTIVE", "CLOSED", "RETIRED"];

const DB_PLAN_VOCABULARY = assertDecl(
  "ifrs.db-plan-status-vocabulary",
  "Every rendered plan obeys the 0262 closed status ladder (DRAFT/ACTIVE/CLOSED/RETIRED) — the register's own CHECK domain re-proven over the read",
  "خطة ذات منافع محددة خارج المفردات المغلقة للحالة (0262) — التصدير محجوب",
  "A defined-benefit plan outside the 0262 closed status vocabulary — export blocked",
);

function dbPlanVocabularyResult(
  rows: readonly { readonly status: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (!DB_PLAN_STATUSES.includes(row.status)) {
      offenders.push(row.status);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.db-plan-status-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `خطط تخالف المفردات المغلقة: ${offenders.join("، ")}`,
          `Plans violating the closed vocabulary: ${offenders.join(", ")}`,
        ),
  };
}

const DB_RECONCILIATION_DELTA_LAW = assertDecl(
  "ifrs.db-reconciliation-delta-law",
  "Every rendered plan's reconciliation delta equals its net DB liability minus the payroll EOS entitlement total at 4dp — the honest two-sided view's own algebra re-proven over the rendered rows (a disclosure, never a forced equality, never a write to the payroll plane)",
  "فرق المطابقة لا يطابق جبر الطية (الالتزام الصافي ناقص استحقاقات نهاية الخدمة) — التصدير محجوب",
  "The reconciliation delta does not equal the net DB liability minus the payroll EOS entitlement — export blocked",
);

function dbReconciliationDeltaResult(
  rows: readonly {
    readonly planCode: string;
    readonly netDbLiability: string;
    readonly entitlementTotal: string;
    readonly reconciliationDelta: string;
  }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    const left = new Decimal(row.reconciliationDelta)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const right = new Decimal(row.netDbLiability)
      .minus(new Decimal(row.entitlementTotal))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    if (left !== right) {
      offenders.push(`${row.planCode}:${left}!=${right}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.db-reconciliation-delta-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `خطط تخالف جبر فرق المطابقة: ${offenders.join("، ")}`,
          `Plans violating the delta algebra: ${offenders.join(", ")}`,
        ),
  };
}

export const ifrsDbPlanPositionContract = defineReport({
  id: "ifrs.db-plan-position",
  version: 1,
  title: bilingual(
    "مركز خطط المنافع المحددة (IAS 19)",
    "Defined-Benefit Plan Position (IAS 19)",
  ),
  category: "ifrs",
  plane: "tenant",
  description: bilingual(
    "مركز خطط المنافع المحددة لمعيار IAS 19: مسير سجل الخطط نفسه مع مركز كل خطة كما يحسبه محرك الوحدة نفسها (الالتزام الصافي للمنافع المحددة طية دفاتر المحرك، وتكلفة الخدمة والفائدة الصافية المعترف بهما في قائمة الدخل منذ أول تشغيلة، وحمل احتياطي إعادة القياس في حقوق الملكية حيث تهبط المكاسب والخسائر الاكتوارية — أبداً في الأرباح والخسائر — مع ثلاثية آخر تشغيلة تقييم بتاريخها) إلى جانب نسخة الافتراضات النشطة نفسها (معدل الخصم ونمو الرواتب وجدول الوفيات ومعدل الدوران، كل معدل موثق المصدر) وتغذية نهاية الخدمة من كشوف الرواتب للقراءة فقط (عدد الموظفين وإجمالي الاستحقاق والمخصص) وفرق المطابقة بين الالتزام الصافي والاستحقاق",
    "The IAS 19 defined-benefit plan position: the plan register's own walk with each plan's position as the module's own computation renders it (the net defined-benefit liability folded over the engine's own journals, the service cost and net interest recognized in P&L since the plan's first run, and the remeasurement reserve carrying in equity where the actuarial gains and losses land — never P&L — with the latest valuation run's own trio and its as-of stamp) BESIDE the ACTIVE assumptions version's own rates (the discount rate, the salary growth, the mortality-table citation, the turnover — every rate sourced) + the read-only payroll end-of-service feed (the employee count, the entitlement total, the provision) and the reconciliation delta between the net liability and the entitlement",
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
      "ifrs_db_plans",
      "IfrsOwnershipDisclosureQueriesService.dbPlanPositions (the W-307/W-308 registers' own walk: DbPlansService.listPlans' own board at the created_at axis + DbPlansService.planPosition's own net-DB-liability computation over the engine's OWN journals + ActuarialService.activeAssumption's own versioned-register read + the read-only payroll EOS feed — the DATA-SLOT law, zero parallel computation; D-16 — the feed, never a duplication)",
      ["db_plans", "actuarial_assumptions", "actuarial_runs", "journal_entries", "eosb_calculations"],
      "سجل خطط المنافع المحددة والافتراضات الاكتوارية مع مركز كل خطة",
      "The defined-benefit plan and actuarial assumption registers with each plan's position",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["status"],
    measures: [{ id: "netDbLiability", kind: "balance", source: "db_plans" }],
    sorting: [{ by: "planCode", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [DB_PLAN_VOCABULARY, DB_RECONCILIATION_DELTA_LAW],
  run: async (_ctx, params) => {
    const { ifrsOwnershipDisclosureQueries } = reportingServices();
    const read = await ifrsOwnershipDisclosureQueries.dbPlanPositions({
      dateFrom: params.dateFrom!,
      dateTo: params.dateTo!,
    });

    const dboFold = read.plans
      .reduce((sum, row) => sum.plus(new Decimal(row.netDbLiability)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const serviceFold = read.plans
      .reduce((sum, row) => sum.plus(new Decimal(row.serviceRecognized)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const interestFold = read.plans
      .reduce((sum, row) => sum.plus(new Decimal(row.interestRecognized)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const reserveFold = read.plans
      .reduce((sum, row) => sum.plus(new Decimal(row.remeasurementReserve)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);

    return {
      columns: [
        col("planCode", "رمز الخطة", "Plan code"),
        col("status", "الحالة", "Status"),
        col("benefitFormula", "معادلة المنافع", "Benefit formula"),
        col("currencyCode", "العملة", "Currency"),
        moneyCol("netDbLiability", "الالتزام الصافي (DBO)", "Net DB liability (DBO)"),
        moneyCol("serviceRecognized", "تكلفة الخدمة المعترف بها", "Service recognized"),
        moneyCol("interestRecognized", "الفائدة الصافية المعترف بها", "Net interest recognized"),
        moneyCol("remeasurementReserve", "احتياطي إعادة القياس", "Remeasurement reserve"),
        qtyCol("runCount", "عدد التشغيلات", "Valuation runs"),
        col("latestRunCode", "آخر تشغيلة", "Latest run"),
        col("latestRunAsOf", "بتاريخ آخر تشغيلة", "Latest run as-of", "date"),
        moneyCol("latestRunServiceCost", "تكلفة خدمة آخر تشغيلة", "Latest run service cost"),
        moneyCol("latestRunNetInterest", "فائدة آخر تشغيلة", "Latest run net interest"),
        moneyCol("latestRunRemeasurement", "إعادة قياس آخر تشغيلة", "Latest run remeasurement"),
        col("assumptionCode", "نسخة الافتراضات النشطة", "ACTIVE assumption version"),
        col("assumptionEffectiveFrom", "سريان الافتراضات", "Assumptions effective from", "date"),
        col("discountRate", "معدل الخصم", "Discount rate"),
        col("salaryGrowthRate", "نمو الرواتب", "Salary growth"),
        col("mortalityTable", "جدول الوفيات", "Mortality table"),
        col("turnoverRate", "معدل الدوران", "Turnover rate"),
        qtyCol("payrollEmployeeCount", "موظفو تغذية نهاية الخدمة", "Payroll EOS employees"),
        moneyCol("payrollEntitlementTotal", "إجمالي استحقاق نهاية الخدمة", "Payroll EOS entitlement"),
        moneyCol("payrollProvisionTotal", "مخصص نهاية الخدمة", "Payroll EOS provision"),
        moneyCol("reconciliationDelta", "فرق المطابقة", "Reconciliation delta"),
      ],
      groups: DB_PLAN_STATUSES.map((status) => ({
        key: status,
        label: bilingual(status, status),
      })),
      rows: read.plans.map((row) => ({
        key: row.id,
        groupKey: row.status,
        values: {
          planCode: row.planCode,
          status: row.status,
          benefitFormula: row.benefitFormula,
          currencyCode: row.currencyCode,
          netDbLiability: row.netDbLiability,
          serviceRecognized: row.serviceRecognized,
          interestRecognized: row.interestRecognized,
          remeasurementReserve: row.remeasurementReserve,
          runCount: row.runCount,
          latestRunCode: row.latestRun?.code ?? null,
          latestRunAsOf: row.latestRun?.asOf ?? null,
          latestRunServiceCost: row.latestRun?.serviceCost ?? null,
          latestRunNetInterest: row.latestRun?.netInterest ?? null,
          latestRunRemeasurement: row.latestRun?.remeasurement ?? null,
          assumptionCode: row.activeAssumption?.code ?? null,
          assumptionEffectiveFrom: row.activeAssumption?.effectiveFrom ?? null,
          discountRate: row.activeAssumption?.discountRate ?? null,
          salaryGrowthRate: row.activeAssumption?.salaryGrowthRate ?? null,
          mortalityTable: row.activeAssumption?.mortalityTable ?? null,
          turnoverRate: row.activeAssumption?.turnoverRate ?? null,
          payrollEmployeeCount: row.payrollEosFeed.employeeCount,
          payrollEntitlementTotal: row.payrollEosFeed.entitlementTotal,
          payrollProvisionTotal: row.payrollEosFeed.provisionTotal,
          reconciliationDelta: row.reconciliationDelta,
        },
      })),
      totals: [
        {
          id: "plans-count",
          label: bilingual("عدد الخطط المعروضة", "Plans rendered"),
          amount: String(read.plans.length),
          kind: "sum",
        },
        {
          id: "net-db-liability-grand-total",
          label: bilingual("مجموع الالتزام الصافي", "Net DB liability grand total"),
          amount: dboFold,
          kind: "sum",
        },
        {
          id: "service-recognized-grand-total",
          label: bilingual("مجموع تكلفة الخدمة المعترف بها", "Service recognized grand total"),
          amount: serviceFold,
          kind: "sum",
        },
        {
          id: "net-interest-grand-total",
          label: bilingual("مجموع الفائدة الصافية المعترف بها", "Net interest recognized grand total"),
          amount: interestFold,
          kind: "sum",
        },
        {
          id: "remeasurement-reserve-grand-total",
          label: bilingual("مجموع احتياطي إعادة القياس", "Remeasurement reserve grand total"),
          amount: reserveFold,
          kind: "sum",
        },
      ],
      assertionResults: [
        dbPlanVocabularyResult(read.plans),
        dbReconciliationDeltaResult(
          read.plans.map((row) => ({
            planCode: row.planCode,
            netDbLiability: row.netDbLiability,
            entitlementTotal: row.payrollEosFeed.entitlementTotal,
            reconciliationDelta: row.reconciliationDelta,
          })),
        ),
      ],
      notes: [
        bilingual(
          "المركز هو حساب وحدة الخطط نفسه (DbPlansService.planPosition) — تكلفة الخدمة والفائدة الصافية في قائمة الدخل وإعادة القياس في احتياطي حقوق الملكية (شكل G-87)؛ والافتراضات النشطة هي نسخة السجل الإصداري النشطة نفسها وكل معدل موثق المصدر (قانون D-05)؛ وتغذية نهاية الخدمة قراءة فقط من سجلات الرواتب (قانون D-16 — التغذية لا الاستنساخ)",
          "The position is the plan module's own computation (DbPlansService.planPosition) — the service cost and net interest in P&L, the remeasurements in the equity reserve (the G-87 shape); the active assumptions are the versioned register's own ACTIVE version with every rate sourced (the D-05 law); the end-of-service feed is a READ-ONLY consumption of the payroll registers (the D-16 law — the feed, never a duplication)",
        ),
        bilingual(
          "فرق المطابقة إفصاح صادق بين الالتزام الصافي واستحقاق نهاية الخدمة من كشوف الرواتب — وجهة نظر للمدقق يشرحها، وليس تسوية مفروضة ولا كتابة في مستوى الرواتب",
          "The reconciliation delta is the honest two-sided view between the net liability and the payroll end-of-service entitlement — a disclosure the auditor explains, never a forced equality, never a write to the payroll plane",
        ),
      ],
    };
  },
});
