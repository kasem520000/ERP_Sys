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
 * `ifrs.sbp.expense` — the IFRS 2 share-based-payment expense board:
 * the W-306 grants register's own walk at the grant-date axis (the
 * grants board's own rows with the plan join + the posted-slice
 * progress fold over the engine's OWN journals) BESIDE each grant's
 * own schedule read (SbpService.grantSchedule VERBATIM — the
 * recognized/remaining slice split over the engine's journals, the
 * vesting-conditions' own counts, the cash-settled liability fold
 * + the remeasurement runs count — the class that remeasures
 * through the engine each period).
 *
 * THE CONSERVATION LAW (the schedule's own algebra): every rendered
 * grant's recognized total + remaining total == the grant-date fair
 * value at 4dp — the vesting schedule's own conservation re-proven
 * over the rendered rows at render time (a forfeiture reverses the
 * remaining schedule; the tie still holds — the reversal posts into
 * the same fold).
 *
 * THE VOCABULARY LAW (0261's own CHECKs): every rendered grant's
 * status sits in the closed ladder (DRAFT/ACTIVE/VESTED/FORFEITED/
 * RETIRED) + the settlement type in the closed set
 * (EQUITY_SETTLED/CASH_SETTLED) — the register's own CHECK domains
 * re-proven over the read.
 *
 * Permission `ifrs.disclosures.read` (the 0253-seeded key, matrix
 * §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new key).
 */

const SBP_GRANT_STATUSES: readonly string[] = [
  "DRAFT",
  "ACTIVE",
  "VESTED",
  "FORFEITED",
  "RETIRED",
];
const SBP_SETTLEMENT_TYPES: readonly string[] = ["EQUITY_SETTLED", "CASH_SETTLED"];

const SBP_VOCABULARY = assertDecl(
  "ifrs.sbp-vocabulary",
  "Every rendered grant obeys the 0261 closed ladders (status DRAFT/ACTIVE/VESTED/FORFEITED/RETIRED; settlement EQUITY_SETTLED/CASH_SETTLED) — the register's own CHECK domains re-proven over the read",
  "منحة خارج المفردات المغلقة للحالة أو صنف التسوية (0261) — التصدير محجوب",
  "A grant outside the 0261 closed status/settlement vocabulary — export blocked",
);

function sbpVocabularyResult(
  rows: readonly { readonly grantStatus: string; readonly settlementType: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (
      !SBP_GRANT_STATUSES.includes(row.grantStatus) ||
      !SBP_SETTLEMENT_TYPES.includes(row.settlementType)
    ) {
      offenders.push(`${row.grantStatus}/${row.settlementType}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.sbp-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `منح تخالف المفردات المغلقة: ${offenders.join("، ")}`,
          `Grants violating the closed vocabulary: ${offenders.join(", ")}`,
        ),
  };
}

const SBP_SLICE_TIE = assertDecl(
  "ifrs.sbp-slice-tie",
  "Every rendered grant's recognized total plus its remaining total equals the grant-date fair value at 4dp — the vesting schedule's own conservation law re-proven over the rendered rows (a forfeiture reverses the remaining schedule; the tie still holds)",
  "المعترف به زائد المتبقي لا يطابق القيمة العادلة بتاريخ المنحة — التصدير محجوب",
  "The recognized plus remaining total does not tie to the grant-date fair value — export blocked",
);

function sbpSliceTieResult(
  rows: readonly {
    readonly grantCode: string;
    readonly grantFairValue: string;
    readonly recognizedTotal: string;
    readonly remainingTotal: string;
  }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    const left = new Decimal(row.recognizedTotal)
      .plus(new Decimal(row.remainingTotal))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const right = new Decimal(row.grantFairValue)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    if (left !== right) {
      offenders.push(`${row.grantCode}:${left}!=${right}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.sbp-slice-tie",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `منح تخالف قانون حفظ الجدول: ${offenders.join("، ")}`,
          `Grants violating the schedule conservation law: ${offenders.join(", ")}`,
        ),
  };
}

export const ifrsSbpExpenseContract = defineReport({
  id: "ifrs.sbp.expense",
  version: 1,
  title: bilingual(
    "مصروف المدفوعات على أساس الأسهم (IFRS 2)",
    "Share-Based-Payment Expense (IFRS 2)",
  ),
  category: "ifrs",
  plane: "tenant",
  description: bilingual(
    "لوحة مصروف المدفوعات على أساس الأسهم لمعيار IFRS 2 خلال الفترة: مسير سجل المنح نفسه عند محور تاريخ المنحة (كل منحة برمزها وخطتها وصنف تسويتها وحالتها ووحداتها والقيمة العادلة للوحدة والقيمة العادلة بتاريخ المنحة من مدخلات نموذج موثقة) مع جدول كل منحة نفسه: المكوّن المعترف به والمتبقي (الشرائح المرحلة عبر محرك الترحيل نفسه) وعدد الشرائح المرحلة من أصل جدول التقييد وشرط التقييد المحققة من المسجلة، وحمل الالتزام النقدي وطوارت إعادة القياس لصنف التسوية النقدية",
    "The IFRS 2 share-based-payment expense board over the period: the grants register's own walk at the grant-date axis (every grant with its code, its plan, its settlement class, its status, its units, the fair value per unit, and the grant-date fair value from the sourced model inputs) with each grant's own schedule: the recognized and remaining slices (the slices posted through the engine's OWN journals), the posted-slice progress against the vesting schedule, the met/recorded vesting-conditions counts, and the cash-settled class's liability carrying with its remeasurement runs",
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
      "ifrs_sbp",
      "IfrsOwnershipDisclosureQueriesService.sbpExpense (the W-306 registers' own walk: SbpService.listGrants' own board at the grant-date axis BESIDE SbpService.grantSchedule's own recognized/remaining split over the engine's OWN journals + the cash-settled liability fold + the remeasurement runs count — the DATA-SLOT law, zero parallel computation)",
      ["sbp_plans", "sbp_grants", "journal_entries"],
      "سجل خطط ومنح المدفوعات على أساس الأسهم مع جداول التقييد",
      "The share-based-payment plans and grants registers with the vesting schedules",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["settlementType"],
    measures: [{ id: "grantFairValue", kind: "sum", source: "sbp_grants" }],
    sorting: [{ by: "grantDate", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [SBP_VOCABULARY, SBP_SLICE_TIE],
  run: async (_ctx, params) => {
    const { ifrsOwnershipDisclosureQueries } = reportingServices();
    const read = await ifrsOwnershipDisclosureQueries.sbpExpense({
      dateFrom: params.dateFrom!,
      dateTo: params.dateTo!,
    });

    const equityGrants = read.grants.filter((row) => row.settlementType === "EQUITY_SETTLED");
    const cashGrants = read.grants.filter((row) => row.settlementType === "CASH_SETTLED");
    const recognizedFold = read.grants
      .reduce((sum, row) => sum.plus(new Decimal(row.recognizedTotal)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const remainingFold = read.grants
      .reduce((sum, row) => sum.plus(new Decimal(row.remainingTotal)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const liabilityFold = read.grants
      .filter((row) => row.liabilityCarrying !== null)
      .reduce((sum, row) => sum.plus(new Decimal(row.liabilityCarrying!)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);

    return {
      columns: [
        col("grantCode", "رمز المنحة", "Grant code"),
        col("planCode", "رمز الخطة", "Plan code"),
        col("planName", "الخطة", "Plan"),
        col("settlementType", "صنف التسوية", "Settlement type"),
        col("grantStatus", "الحالة", "Status"),
        col("grantDate", "تاريخ المنحة", "Grant date", "date"),
        col("vestingStartDate", "بداية التقييد", "Vesting start", "date"),
        col("vestingEndDate", "نهاية التقييد", "Vesting end", "date"),
        qtyCol("vestingMonths", "أشهر التقييد", "Vesting months"),
        qtyCol("units", "الوحدات", "Units"),
        moneyCol("fairValuePerUnit", "القيمة العادلة للوحدة", "FV per unit"),
        moneyCol("grantFairValue", "القيمة العادلة للمنحة", "Grant fair value"),
        moneyCol("recognizedTotal", "المعترف به", "Recognized"),
        moneyCol("remainingTotal", "المتبقي", "Remaining"),
        qtyCol("postedSlices", "الشرائح المرحلة", "Posted slices"),
        qtyCol("scheduleRows", "أسطر الجدول", "Schedule rows"),
        qtyCol("conditionsMet", "الشروط المحققة", "Conditions met"),
        qtyCol("conditionsTotal", "الشروط المسجلة", "Conditions recorded"),
        moneyCol("liabilityCarrying", "حمل الالتزام النقدي", "Cash-settled liability"),
        qtyCol("remeasurementRunCount", "إعادات قياس التسوية النقدية", "Cash remeasurements"),
      ],
      groups: SBP_SETTLEMENT_TYPES.map((type) => ({
        key: type,
        label: bilingual(
          type === "EQUITY_SETTLED" ? "تسوية بالأسهم" : "تسوية نقدية",
          type === "EQUITY_SETTLED" ? "Equity-settled" : "Cash-settled",
        ),
      })),
      rows: read.grants.map((row) => ({
        key: row.id,
        groupKey: row.settlementType,
        values: {
          grantCode: row.grantCode,
          planCode: row.planCode,
          planName: row.planName,
          settlementType: row.settlementType,
          grantStatus: row.grantStatus,
          grantDate: row.grantDate,
          vestingStartDate: row.vestingStartDate,
          vestingEndDate: row.vestingEndDate,
          vestingMonths: row.vestingMonths,
          units: row.units,
          fairValuePerUnit: row.fairValuePerUnit,
          grantFairValue: row.grantFairValue,
          recognizedTotal: row.recognizedTotal,
          remainingTotal: row.remainingTotal,
          postedSlices: row.postedSlices,
          scheduleRows: row.scheduleRows,
          conditionsMet: row.conditionsMet,
          conditionsTotal: row.conditionsTotal,
          liabilityCarrying: row.liabilityCarrying,
          remeasurementRunCount: row.remeasurementRunCount,
        },
      })),
      totals: [
        {
          id: "grants-count",
          label: bilingual("عدد المنح المعروضة", "Grants rendered"),
          amount: String(read.grants.length),
          kind: "sum",
        },
        {
          id: "equity-grants-count",
          label: bilingual("منح التسوية بالأسهم", "Equity-settled grants"),
          amount: String(equityGrants.length),
          kind: "sum",
        },
        {
          id: "cash-grants-count",
          label: bilingual("منح التسوية النقدية", "Cash-settled grants"),
          amount: String(cashGrants.length),
          kind: "sum",
        },
        {
          id: "recognized-grand-total",
          label: bilingual("مجموع المعترف به", "Recognized grand total"),
          amount: recognizedFold,
          kind: "sum",
        },
        {
          id: "remaining-grand-total",
          label: bilingual("مجموع المتبقي", "Remaining grand total"),
          amount: remainingFold,
          kind: "sum",
        },
        {
          id: "cash-liability-grand-total",
          label: bilingual("حمل الالتزام النقدي الإجمالي", "Cash-settled liability total"),
          amount: liabilityFold,
          kind: "sum",
        },
      ],
      assertionResults: [
        sbpVocabularyResult(read.grants),
        sbpSliceTieResult(read.grants),
      ],
      notes: [
        bilingual(
          "المعترف به والمتبقي هما جدول الخدمة نفسه (SbpService.grantSchedule) — الشرائح المرحلة عبر محرك الترحيل القائم بقوانين G-86، والقيمة العادلة بتاريخ المنحة من مدخلات نموذج موثقة (قانون D-05 — لا أسعار مؤلفة)؛ وصنف التسوية النقدية يعاد قياسه كل فترة عبر المحرك نفسه (الحمل المعروض هو طية الالتزام نفسها)",
          "The recognized and remaining totals are the service schedule itself (SbpService.grantSchedule) — the slices posted through the standing engine (the G-86 line shape), the grant-date fair value from sourced model inputs (the D-05 law — never fabricated prices); the cash-settled class remeasures through the same engine each period (the rendered carrying is the liability fold's own)",
        ),
        bilingual(
          "مسير السجل الخام يُعرض بحد ٥٠٠ صف (قانون السجل المحدود) — الطيات طيات الصفوف المعروضة",
          "The raw register walk renders at the disclosed 500-row cap (the bounded register law) — the folds are the rendered rows' own",
        ),
      ],
    };
  },
});
