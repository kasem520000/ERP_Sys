import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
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
import type { GrowthReconcileRow } from "./growth-revenue-queries";

/**
 * PHASE-065 (W-274 — T-07, D-14/D-15, dated 2026-12-18; REPORT_CATALOG's
 * PHASE-065 row): `growth.revenue-overview` — the platform-OPERATOR's
 * MRR/ARR revenue board over the WHOLE fleet's billing register: the
 * 0243 definer fold (every figure the SQL's own — the monthly-share
 * normalization the migration's own COMMENT discloses: monthly invoices
 * count their full amount, ANNUAL invoices count amount ÷ 12 amortized,
 * odd lengths the nearest 30-day multiple; ARR = MRR × 12; the dominant
 * currency the 0241 single-currency class) + THE D-15 RECONCILIATION
 * TIE — the block-on-fail `growth.mrr-tie`: the fold's aggregate must
 * tie EXACTLY to the raw line-by-line monthly-share sum of the month's
 * dominant-currency covering invoices (both computed inside the
 * definer SQL — the DATA-SLOT law; the money never touches a
 * JavaScript float). The tie holds iff the month's covering corpus is
 * single-dominant-currency; a genuinely MIXED-currency month breaks
 * it — the run completes with the FAILED assertion (the banner law)
 * and every export is blocked server-side: the dashboard refuses to
 * present a crossed-currency sum as one reconciled MRR (any drift is
 * the assertion's own input, never a silent figure).
 *
 * THE PLANE (D-14 — the FIRST platform-plane contract):
 * plane: "platform" — the run path executes in the operator's session
 * (the @PlatformScope console route drives the engine with the
 * operator's own permission set + the platformDriven exemption — the
 * platform.quota-usage precedent's class; the folds read the fleet
 * through the platform-scope definer projections; the run row lands
 * in the platform tenant's register, the D-18 class). The board
 * renders on the platform console — NEVER the tenant analytics area.
 *
 * Permission `growth.analytics.view` (the 0239-seeded key, matrix
 * §3.41: platform_admin template ONLY — a tenant user is 403 on every
 * route here, by design; NO new key — the drift 483 unchanged).
 *
 * THE MONTH LAW: the month param is the ISO month (YYYY-MM, required);
 * the fold renders the month starting p_month — a malformed or absent
 * month is the typed param refusal (the zod floor), never a silently
 * defaulted board.
 */

const GROWTH_MRR_TIE = assertDecl(
  "growth.mrr-tie",
  "The month's MRR fold ties EXACTLY to the raw line-by-line monthly-share sum of the covering subscription invoices of the dominant currency — both computed inside the definer SQL (a mixed-currency month breaks the tie; the dashboard refuses to present a crossed-currency sum as one reconciled MRR)",
  "طي الإيراد الشهري لا يطابق مجموع الصفوف الخام لفواتير الشهر بعملتها المهيمنة — التصدير محجوب",
  "The month's MRR fold does not tie to the raw invoice sum of the month's dominant currency — export blocked",
);

function growthMrrTieResult(reconcile: GrowthReconcileRow): AssertionResult {
  return {
    id: "growth.mrr-tie",
    status: reconcile.tie ? "PASS" : "FAIL",
    compared: { left: reconcile.invoiceSum, right: reconcile.foldMrr },
    detail: reconcile.tie
      ? undefined
      : bilingual(
          `مجموع الصفوف الخام (${reconcile.invoiceSum}) لا يطابق طي المحرك (${reconcile.foldMrr}) — الشهر مختلط العملات أو منحرف عن السجل`,
          `The raw invoice sum (${reconcile.invoiceSum}) does not tie to the fold's MRR (${reconcile.foldMrr}) — a mixed-currency or drifted month`,
        ),
  };
}

export const growthRevenueOverviewContract = defineReport({
  id: "growth.revenue-overview",
  version: 1,
  title: bilingual("لوحة الإيرادات الشهرية والسنوية", "Revenue Overview (MRR/ARR)"),
  category: "growth",
  plane: "platform",
  description: bilingual(
    "لوحة مشغل المنصة لإيرادات الأسطول كاملاً: الإيراد الشهري المتكرر (MRR) والإيراد السنوي المتكرر (ARR) وعدد المستأجرين النشطين للشهر المختار — طيٌّ على فواتير الاشتراك الشاملة للشهر (الشهرية بكامل قيمتها، والسنوية بقيمتها ÷ ١٢ مُستهلكة، والأطوال الفردية لأقرب مضاعف ثلاثيني — القراءة الموثقة داخل الدالة نفسها)، مع تسوية الإيراد الشهري (D-15): طي المحرك يطابق تماماً مجموع الصفوف الخام لفواتير الشهر بعملتها المهيمنة — أي انحراف أو خلط عملات يحجب التصدير ويُعرض كرفضٍ صادق، لا رقمٌ صامت",
    "The platform operator's fleet revenue board: the month's MRR + ARR + active-tenant count — the fold over the covering subscription invoices (monthly invoices at their full amount, ANNUAL invoices at amount ÷ 12 amortized, odd lengths at the nearest 30-day multiple — the reading disclosed inside the function itself), with THE MRR RECONCILIATION (D-15): the engine's fold ties EXACTLY to the raw line-by-line sum of the month's dominant-currency covering invoices — any drift or mixed currency blocks the export and renders as an honest refusal, never a silent figure",
  ),
  parameters: z.object({
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "the ISO month (YYYY-MM)"),
    locale: LOCALE,
  }),
  requiredPermission: "growth.analytics.view",
  dataSources: [
    source(
      "growth",
      "GrowthRevenueQueriesService.revenueOverviewRead (the 0243 definer folds — erp.growth_mrr_fold over subscription_invoices + erp.growth_revenue_reconcile, the platform-scope UoW read; every figure the definer SQL's own — the DATA-SLOT law; zero parallel computation)",
      ["subscription_invoices"],
      "طيا الإيراد الشهري والتسوية على فواتير الاشتراك عبر دالتَي المنصة المحكومتين",
      "The MRR fold and the reconciliation over the subscription invoices through the two platform-guarded definer functions",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: [],
    measures: [
      { id: "mrr", kind: "sum", source: "erp.growth_mrr_fold" },
      { id: "arr", kind: "derived", source: "mrr × 12" },
      { id: "activeTenants", kind: "count", source: "subscription_invoices.tenant_id" },
    ],
    sorting: [{ by: "month", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [GROWTH_MRR_TIE],
  run: async (_ctx, params) => {
    const { growthRevenueQueries } = reportingServices();
    const monthStart = `${params.month!}-01`;
    const read = await growthRevenueQueries.revenueOverviewRead(monthStart);
    const { fold, reconcile } = read;
    return {
      columns: [
        col("month", "الشهر", "Month", "date"),
        moneyCol("mrr", "الإيراد الشهري المتكرر", "MRR"),
        moneyCol("arr", "الإيراد السنوي المتكرر", "ARR"),
        qtyCol("activeTenants", "المستأجرون النشطون", "Active tenants"),
        col("currency", "العملة المهيمنة", "Dominant currency"),
      ],
      groups: [],
      rows: [
        {
          key: fold.month,
          values: {
            month: fold.month,
            mrr: fold.mrr,
            arr: fold.arr,
            activeTenants: fold.activeTenants,
            currency: fold.currency ?? "—",
          },
        },
      ],
      totals: [
        {
          id: "raw-invoice-sum",
          label: bilingual(
            "مجموع الصفوف الخام لفواتير الشهر (العملة المهيمنة)",
            "The month's raw invoice sum (dominant currency)",
          ),
          amount: reconcile.invoiceSum,
          kind: "sum",
        },
        {
          id: "fold-mrr",
          label: bilingual(
            "طي المحرك للإيراد الشهري",
            "The engine's MRR fold",
          ),
          amount: reconcile.foldMrr,
          kind: "sum",
        },
      ],
      assertionResults: [growthMrrTieResult(reconcile)],
      notes: [
        bilingual(
          "التطبيع: الفواتير الشهرية بكامل قيمتها لكل شهر تغطيه، والسنوية بقيمتها ÷ ١٢ لكل شهر مغطى (حساب الثلاثين يوماً الخاص بالمحرك — القراءة موثقة داخل الدالة)؛ العملة هي مجموعة الإيراد الأعلى (افتراض العملة الواحدة — التسوية هي الحارس)",
          "The normalization: monthly invoices at their full amount for each month they cover, ANNUAL invoices at amount ÷ 12 per covered month (the engine's own 30-day arithmetic — the reading disclosed inside the function); the currency is the max-revenue group (the single-currency assumption — the reconciliation is the guard)",
        ),
      ],
    };
  },
});
