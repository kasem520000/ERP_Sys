import { z } from "zod";

import { Decimal } from "@erp/domain-core";

import type { AssertionResult } from "../../application/contract";
import {
  LOCALE,
  assertDecl,
  bilingual,
  col,
  defineReport,
  moneyCol,
  source,
} from "../kit";
import { deferredBalances, prepaidBalances } from "./accrual-queries";

/**
 * PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21) ·
 * `accounting.deferred-prepaid-balances` — the deferred-revenue liability
 * + the prepaid-expense coverage balance report: the W-321/W-323 balance
 * folds' own rows VERBATIM (per linked schedule: the registered amount ·
 * the released/amortized-to-date · the remaining total · the coverage
 * window · the posted-through cursor · the next release period · the
 * source invoice link), grouped per (customer, contract) on the deferred
 * side and per supplier on the prepaid side — every figure the engines'
 * own `balances()` folds (the DATA-SLOT law, zero parallel computation;
 * never a mutated column, never a re-derived number).
 *
 * THE CONSERVATION LAW (the W-320 completeness law — BR-117's own
 * substrate): per schedule Σ released + Σ remaining = the registered
 * amount EXACTLY at 4dp HALF_UP — the engines re-prove it at every read
 * and this contract re-proves it over the RENDERED rows at render time
 * (the `accounting.release-conservation-law` block-on-fail assertion —
 * an anomaly is the typed integrity refusal, never a fabricated
 * balance).
 *
 * Permission `accounting.allocation.read` (the 0270-seeded family key,
 * the §12 module-register reuse rule — the same key the allocation
 * boards ride; NO new key).
 */

const CONSERVATION_LAW = assertDecl(
  "accounting.release-conservation-law",
  "Every rendered schedule's released (or amortized) total plus its remaining total equals its registered amount at 4dp — the W-320 completeness law re-proven over the rendered rows (never a mutated column, never a second fold)",
  "المنصرف (أو المستهلك) زائد المتبقي لا يطابق مبلغ الجدول المسجل — التصدير محجوب",
  "The released (or amortized) plus the remaining does not equal the registered schedule amount — export blocked",
);

/** The conservation fold over the rendered rows (both families — the
 * deferred released arm and the prepaid amortized arm). */
export function conservationLawResult(
  rows: readonly {
    readonly kind: "DEFERRED_REVENUE" | "PREPAID_EXPENSE";
    readonly code: string;
    readonly amount: string;
    readonly releasedOrAmortized: string;
    readonly remaining: string;
  }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    const left = new Decimal(row.releasedOrAmortized)
      .plus(new Decimal(row.remaining))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const right = new Decimal(row.amount)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    if (left !== right) {
      offenders.push(`${row.code}:${left}!=${right}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "accounting.release-conservation-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `جداول تخالف قانون الربط: ${offenders.join("، ")}`,
          `Schedules violating the conservation law: ${offenders.join(", ")}`,
        ),
  };
}

export const accountingDeferredPrepaidBalancesContract = defineReport({
  id: "accounting.deferred-prepaid-balances",
  version: 1,
  title: bilingual(
    "أرصدة الإيرادات المؤجلة والمصروفات المدفوعة مقدمًا",
    "Deferred-Revenue & Prepaid-Expense Balances",
  ),
  category: "financial",
  plane: "tenant",
  description: bilingual(
    "تقرير أرصدة الاستحقاق: طية أرصدة الالتزام المؤجل (الإيرادات المؤجلة) لكل مجموعة عميل/عقد — المجمَّع والمنصرف حتى تاريخه والمتبقي مع نافذة الجدول ومؤشر الترحيل وفترة الإصدار القادمة ورابط الفاتورة المصدر — بجانب طية أرصدة التغطية (المصروفات المدفوعة مقدمًا) لكل مورد مع نافذة التغطية؛ كل رقم من طيتي المحرك نفسهما (قانون خانة البيانات — لا عمود مخزّن ولا رقم يعاد اشتقاقه)، وقانون الحفظ (المنصرف + المتبقي = المبلغ) يُعاد إثباته على الصفوف المعروضة",
    "The accrual balances report: the deferred-revenue liability fold per customer/contract group — the scheduled, released-to-date, and remaining totals with the schedule window, the posted-through cursor, the next release period, and the source invoice link — BESIDE the prepaid-expense coverage fold per supplier with its coverage window; every figure the two engines' own folds (the DATA-SLOT law — no stored column, no re-derived number), with the conservation law (released + remaining = the amount) re-proven over the rendered rows",
  ),
  parameters: z.object({ locale: LOCALE }),
  requiredPermission: "accounting.allocation.read",
  dataSources: [
    source(
      "accounting_accrual",
      "deferredBalances + prepaidBalances (the W-321/W-323 stateless balance services' own folds over the linked DEFERRED_REVENUE / PREPAID_EXPENSE schedules — the DATA-SLOT law, zero parallel computation)",
      ["allocation_schedules", "allocation_schedule_lines", "sales_invoices", "supplier_invoices"],
      "طيتا أرصدة الإيرادات المؤجلة والمصروفات المدفوعة مقدمًا كما حسبهما المحرك",
      "The deferred-revenue and prepaid-expense balance folds as the engines computed them",
    ),
  ],
  scopeRules: { asOf: "forbidden", dateRange: "optional" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["kind"],
    measures: [{ id: "remaining", kind: "sum", source: "allocation_schedules" }],
    sorting: [{ by: "code", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [CONSERVATION_LAW],
  run: async (_ctx, _params) => {
    const [deferred, prepaid] = await Promise.all([deferredBalances(), prepaidBalances()]);

    const rows = [
      ...deferred.groups.flatMap((group) =>
        group.schedules.map((schedule) => ({
          kind: "DEFERRED_REVENUE" as const,
          owner:
            (group.customerNameAr ?? group.customerName ?? group.customerId) +
            (group.contractId === null ? "" : ` / ${group.contractId.slice(0, 8)}`),
          scheduleId: schedule.scheduleId,
          code: schedule.code,
          name: schedule.name,
          rule: schedule.rule,
          amount: schedule.amount,
          releasedOrAmortized: schedule.releasedTotal,
          remaining: schedule.remainingTotal,
          currencyCode: schedule.currencyCode,
          startDate: schedule.startDate,
          endDate: schedule.endDate,
          postedThrough: schedule.postedThrough,
          nextPeriodKey: schedule.nextPeriodKey,
          invoiceNo: schedule.invoiceNo,
        })),
      ),
      ...prepaid.groups.flatMap((group) =>
        group.schedules.map((schedule) => ({
          kind: "PREPAID_EXPENSE" as const,
          owner: group.supplierNameAr ?? group.supplierName ?? group.supplierId,
          scheduleId: schedule.scheduleId,
          code: schedule.code,
          name: schedule.name,
          rule: schedule.rule,
          amount: schedule.amount,
          releasedOrAmortized: schedule.amortizedTotal,
          remaining: schedule.remainingTotal,
          currencyCode: schedule.currencyCode,
          startDate: schedule.startDate,
          endDate: schedule.endDate,
          postedThrough: schedule.postedThrough,
          nextPeriodKey: schedule.nextPeriodKey,
          invoiceNo: schedule.invoiceNo,
        })),
      ),
    ];

    return {
      columns: [
        col("kind", "الصنف", "Kind"),
        col("owner", "العميل / المورد", "Customer / supplier"),
        col("code", "رمز الجدول", "Schedule code"),
        col("name", "اسم الجدول", "Schedule name"),
        col("rule", "القاعدة", "Rule"),
        moneyCol("amount", "المبلغ المسجل", "Registered amount"),
        moneyCol("releasedOrAmortized", "المنصرف / المستهلك", "Released / amortized"),
        moneyCol("remaining", "المتبقي", "Remaining"),
        col("currencyCode", "العملة", "Currency"),
        col("startDate", "بداية النافذة", "Window start", "date"),
        col("endDate", "نهاية النافذة", "Window end", "date"),
        col("postedThrough", "مرحّل حتى", "Posted through"),
        col("nextPeriodKey", "الإصدار القادم", "Next release"),
        col("invoiceNo", "الفاتورة المصدر", "Source invoice"),
      ],
      groups: [
        { key: "DEFERRED_REVENUE", label: bilingual("إيرادات مؤجلة", "Deferred revenue") },
        { key: "PREPAID_EXPENSE", label: bilingual("مصروف مدفوع مقدمًا", "Prepaid expense") },
      ],
      rows: rows.map((row) => ({
        key: row.scheduleId,
        groupKey: row.kind,
        values: { ...row },
      })),
      totals: [
        {
          id: "schedules-count",
          label: bilingual("عدد الجداول المعروضة", "Schedules rendered"),
          amount: String(rows.length),
          kind: "sum",
        },
        {
          id: "deferred-remaining-total",
          label: bilingual("إجمالي الإيرادات المؤجلة المتبقية", "Deferred-revenue remaining total"),
          amount: deferred.totals.remainingTotal,
          kind: "sum",
        },
        {
          id: "prepaid-remaining-total",
          label: bilingual("إجمالي المدفوع مقدمًا المتبقي", "Prepaid-expense remaining total"),
          amount: prepaid.totals.remainingTotal,
          kind: "sum",
        },
      ],
      assertionResults: [conservationLawResult(rows)],
      notes: [
        bilingual(
          "طيتا الأرصدة من المحرك نفسه عند القراءة الحية — لا عمود مخزّن؛ والمنصرف + المتبقي = المبلغ المسجل بالضبط (قانون الاكتمال W-320) يُعاد إثباته على كل صف معروض",
          "The balance folds are the engines' own LIVE reads — no stored column; and released + remaining = the registered amount EXACTLY (the W-320 completeness law) is re-proven over every rendered row",
        ),
        bilingual(
          "التعديل يعيد تشكيل الذيل غير المرحّل فقط (BR-118) — القِطع المرحّلة حقائق ثابتة داخل الطية",
          "An amendment re-grids only the unposted tail (BR-118) — the posted slices are immutable facts inside the fold",
        ),
      ],
    };
  },
});
