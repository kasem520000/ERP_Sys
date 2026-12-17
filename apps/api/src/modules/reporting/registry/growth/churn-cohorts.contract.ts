import { z } from "zod";

import {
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
import { churnRateAt4dp } from "./growth-revenue-queries";

/**
 * PHASE-065 (W-274 — T-07, D-14, dated 2026-12-18; REPORT_CATALOG's
 * PHASE-065 row): `growth.churn-cohorts` — the platform-OPERATOR's
 * churn + signup-cohort board over the whole fleet: the monthly churn
 * ladder (month, active_at_start, churned, the service-computed churn
 * rate) + the signup cohorts (the tenants' created_at month with the
 * retained-MRR fold at the window's anchor month) — every figure the
 * 0243 definer fold's own (the DATA-SLOT law), the churn RATE the
 * service's own derived 4dp figure (the 0243 fold's own COMMENT: the
 * caller computes it — never a JavaScript float, a zero base renders
 * the honest 0.0000).
 *
 * THE CHURN DEFINITION READING (disclosed at the fold's own COMMENT,
 * carried here): a tenant is CHURNED in month M when its CURRENT
 * subscription carries status IN (SUSPENDED, CANCELLED) — SUSPENDED
 * counts as churned for the dashboard (the honest simple bind); the
 * dating rides the row's own updated_at (the last status-transition
 * stamp — the only dating a current-state register carries; there is
 * NO status-history table); active_at_start = the tenants whose
 * current subscription covers the month's start and had not yet
 * churned by then; a cancel_at_period_end row stays in the active
 * base until the ladder flips (the intent is not the act — no
 * speculative churn).
 *
 * THE PLANE (D-14 — the platform-plane pair's second member):
 * plane: "platform" — the run path executes in the operator's session
 * (the @PlatformScope console route drives the engine; the folds read
 * the fleet through the platform-scope definer projections; the run
 * row lands in the platform tenant's register).
 *
 * Permission `growth.analytics.view` (the 0239-seeded key — NO new
 * key, the one-key pair precedent; the drift 483 unchanged).
 *
 * THE WINDOW LAW: fromMonth ≤ toMonth (the month ladder inclusive on
 * both edges — the zod refine refuses an inverted window at the run
 * seam, the typed param refusal, never a silently empty board).
 */

const GROWTH_CHURN_SHAPE_LAW = assertDecl(
  "growth.churn-shape",
  "Every rendered churn-month row carries the fold's own non-negative active/churned pair with the service's 4dp rate that equals churned ÷ active_at_start (a zero base renders the honest 0.0000) — never a negative or fabricated figure",
  "صف تسرّب بمجموع سالب أو نسبة مُختلقة لقاعدة صفرية — التصدير محجوب",
  "A churn row with a negative count or a fabricated rate for a zero base — export blocked",
);

export const growthChurnCohortsContract = defineReport({
  id: "growth.churn-cohorts",
  version: 1,
  title: bilingual("لوحة التسرّب وفوجات الاشتراك", "Churn & Signup Cohorts"),
  category: "growth",
  plane: "platform",
  description: bilingual(
    "لوحة مشغل المنصة للتسرّب الشهري وفوجات الاشتراك: سلّم التسرّب لكل شهر في النافذة (النشطون في بداية الشهر، والمتسربون فيه — السلم الحالي: SUSPENDED وCANCELLED يُعدّان تسرّباً، بتاريخ آخر تحويل للصف نفسه، والقراءة موثقة) مع النسبة المحسوبة عند أربع منازل، وفوجات الاشتراك (شهر إنشاء المستأجر مع عدد المستأجرين وإيراد الفوج الشهري المحتجز عند شهر نهاية النافذة) — كل رقم طيُّ الدالة نفسها، لا حساب موازٍ",
    "The platform operator's churn + signup-cohort board: the monthly churn ladder within the window (the tenants active at each month's start, the ones churned in it — the current-state ladder: SUSPENDED and CANCELLED both count as churn, dated by the row's own last-transition stamp, the reading disclosed) with the rate computed at four decimals, and the signup cohorts (the tenants' created_at month with the cohort's tenant count and its retained monthly revenue at the window's anchor month) — every figure the fold's own, zero parallel computation",
  ),
  parameters: z
    .object({
      fromMonth: z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "the ISO month (YYYY-MM)"),
      toMonth: z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "the ISO month (YYYY-MM)"),
      locale: LOCALE,
    })
    .refine((params) => params.toMonth >= params.fromMonth, {
      message: "toMonth must be on or after fromMonth (the inclusive window law)",
    }),
  requiredPermission: "growth.analytics.view",
  dataSources: [
    source(
      "growth",
      "GrowthRevenueQueriesService.churnCohortsRead (the 0243 definer fold — erp.growth_churn_cohorts_fold over subscriptions × tenants with the retained-MRR shares over subscription_invoices at the window's anchor, the platform-scope UoW read; every figure the definer SQL's own — the DATA-SLOT law; the churn rate the service's own 4dp derived figure)",
      ["subscriptions", "tenants", "subscription_invoices"],
      "طي التسرّب والفوجات على سجل الاشتراكات والمستأجرين وفواتير الاشتراك عبر دالة المنصة المحكومة",
      "The churn + cohorts fold over the subscriptions and tenants registers with the retained-MRR shares over the subscription invoices, through the platform-guarded function",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["rowKind"],
    measures: [
      { id: "activeAtStart", kind: "count", source: "subscriptions.tenant_id" },
      { id: "churned", kind: "count", source: "subscriptions.tenant_id" },
      { id: "retainedMrr", kind: "sum", source: "subscription_invoices.amount" },
    ],
    sorting: [{ by: "month", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [GROWTH_CHURN_SHAPE_LAW],
  run: async (_ctx, params) => {
    const { growthRevenueQueries } = reportingServices();
    const read = await growthRevenueQueries.churnCohortsRead(
      `${params.fromMonth!}-01`,
      `${params.toMonth!}-01`,
    );
    // THE SHAPE LAW's own check over the read rows: every churn-month row
    // carries the fold's own NON-NEGATIVE active/churned pair and the
    // service's own 4dp rate (re-derived here — a rendered row that
    // disagrees with its own pair is the block-on-fail's own input, as
    // is any negative count; the cohorts' tenant counts non-negative;
    // NB churned MAY legitimately exceed active_at_start under the
    // disclosed reading — a same-month signup-and-suspend tenant never
    // enters the month's start base — so no cross-pair inequality is
    // asserted, only each figure's own shape).
    const shapeOk =
      read.months.every(
        (row) =>
          row.activeAtStart >= 0 &&
          row.churned >= 0 &&
          row.churnRate === churnRateAt4dp(row.churned, row.activeAtStart),
      ) && read.cohorts.every((row) => row.tenants >= 0);
    return {
      columns: [
        col("month", "الشهر", "Month", "date"),
        qtyCol("activeAtStart", "النشطون في بداية الشهر", "Active at start"),
        qtyCol("churned", "المتسربون", "Churned"),
        col("churnRate", "نسبة التسرّب", "Churn rate"),
        col("cohortMonth", "شهر الفوج", "Cohort month", "date"),
        qtyCol("cohortTenants", "مستأجرو الفوج", "Cohort tenants"),
        moneyCol("retainedMrr", "الإيراد الشهري المحتجز", "Retained MRR"),
      ],
      groups: [
        { key: "churn-months", label: bilingual("سلّم التسرّب الشهري", "The monthly churn ladder") },
        { key: "cohorts", label: bilingual("فوجات الاشتراك", "The signup cohorts") },
      ],
      rows: [
        ...read.months.map((row) => ({
          key: `month:${row.month}`,
          groupKey: "churn-months",
          values: {
            month: row.month,
            activeAtStart: String(row.activeAtStart),
            churned: String(row.churned),
            churnRate: `${row.churnRate}%`,
            cohortMonth: "—",
            cohortTenants: "—",
            retainedMrr: "—",
          },
        })),
        ...read.cohorts.map((row) => ({
          key: `cohort:${row.cohortMonth}`,
          groupKey: "cohorts",
          values: {
            month: "—",
            activeAtStart: "—",
            churned: "—",
            churnRate: "—",
            cohortMonth: row.cohortMonth,
            cohortTenants: String(row.tenants),
            retainedMrr: row.retainedMrr,
          },
        })),
      ],
      totals: [
        {
          id: "window-churned",
          label: bilingual(
            `إجمالي المتسربين في النافذة (${params.fromMonth} — ${params.toMonth})`,
            `Total churned in the window (${params.fromMonth} — ${params.toMonth})`,
          ),
          amount: String(read.months.reduce((sum, row) => sum + row.churned, 0)),
          kind: "sum",
        },
        {
          id: "cohort-count",
          label: bilingual("عدد الفوجات في النافذة", "Cohorts in the window"),
          amount: String(read.cohorts.length),
          kind: "sum",
        },
      ],
      assertionResults: [
        {
          id: "growth.churn-shape",
          status: shapeOk ? "PASS" : "FAIL",
          detail: shapeOk
            ? undefined
            : bilingual(
                "صفوف تخالف قانون شكل التسرّب (مجاميع سالبة أو نسبة مُختلقة)",
                "Rows violating the churn shape law (negative counts or a fabricated rate)",
              ),
        },
      ],
      notes: [
        bilingual(
          "قراءة التسرّب: السلم الحالي — SUSPENDED وCANCELLED يُعدّان تسرّباً للوحة، بتاريخ آخر تحويل للصف نفسه (لا يوجد سجل تاريخ للحالات — القراءة الموثقة داخل الدالة)؛ cancel_at_period_end يبقى في القاعدة النشطة حتى يتحول السلم؛ النسبة حساب الخدمة عند أربع منازل، والقاعدة الصفرية تعرض 0.0000 الصادقة",
          "The churn reading: the current-state ladder — SUSPENDED and CANCELLED both count as churn for the dashboard, dated by the row's own last-transition stamp (there is no status-history register — the reading disclosed inside the function); a cancel_at_period_end row stays in the active base until the ladder flips; the rate is the service's own 4dp figure, a zero base rendering the honest 0.0000",
        ),
      ],
    };
  },
});
