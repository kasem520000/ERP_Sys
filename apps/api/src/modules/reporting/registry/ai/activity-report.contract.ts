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
 * PHASE-064 (W-263 — T-15, dated 2026-12-18; the master plan's D-11
 * review plane): `ai.activity-report` — the tenant-admin review of the
 * AI family's own three registers over a period: the append-only audit
 * ledger (ai_interactions — every model call's actor, feature,
 * provider/model, tokens, and disposition, INV-045 clause (3)), the
 * staged-suggestions register (ai_suggestions — the D-05 staging law's
 * own board), and the append-only cost ledger (ai_cost_ledgers — the
 * per-call cost accounting, INV-045 clause (4)) folded per (feature,
 * period) with the window's grand total — every figure the SQL's own
 * fold over the 0233 registers the module's services write (the
 * DATA-SLOT law; zero parallel computation).
 *
 * Permission `ai.audit.view` (the 0234-seeded owner key the audit +
 * cost-ledger review plane rides — D-11's own letter: NO new permission
 * key, the one-key sales.rebates precedent; the drift stays 477 = 477).
 *
 * THE PERIOD LAW: dateFrom ≤ dateTo, inclusive on both edges (the zod
 * refine refuses an inverted window at the run seam — the typed param
 * refusal, never a silently empty board); the timestamptz registers
 * ride created_at, the cost folds ride the ledger's own period_start
 * accounting axis.
 *
 * THE BOUNDED REGISTER LAW: the raw interaction/suggestion rows render
 * at the disclosed LIMIT 500 cap — the interactions total carries the
 * FULL in-window count (the board never under-reports the ledger it
 * summarizes), the suggestions total carries the honest rendered count.
 */

/** The 0233 disposition closed set — the audit ledger's own CHECK domain
 * (ck_ai_interactions_disposition_values), re-checked over the
 * returned rows at render time (a register the schema law already
 * guards; the report law proves the read composes it verbatim). */
const AI_DISPOSITIONS: readonly string[] = [
  "answered",
  "refused",
  "error",
  "staged",
  "suggested",
  "skipped",
];

const AI_DISPOSITION_VOCABULARY = assertDecl(
  "ai.disposition-vocabulary",
  "Every rendered audit-ledger row's disposition sits in the 0233 closed set (answered/refused/error/staged/suggested/skipped) — the register's own CHECK domain re-proven over the read",
  "صف تدقيق خارج المفردات المغلقة لنتائج النداءات (0233) — التصدير محجوب",
  "An audit row outside the 0233 closed disposition vocabulary — export blocked",
);

function aiDispositionVocabularyResult(
  rows: readonly { readonly disposition: string; readonly feature: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    if (!AI_DISPOSITIONS.includes(row.disposition)) {
      offenders.push(`${row.feature}:${row.disposition}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ai.disposition-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `صفوف تخالف مفردات نتائج النداءات المغلقة: ${offenders.join("، ")}`,
          `Rows violating the closed disposition vocabulary: ${offenders.join(", ")}`,
        ),
  };
}

const AI_COST_TIE = assertDecl(
  "ai.cost-tie",
  "The cost ledger's own SQL grand total equals the Decimal fold of the rendered per-(feature, period) rows — the money never touches a JavaScript float",
  "مجموع سجل التكاليف لا يطابق طي الصفوف المعروضة — التصدير محجوب",
  "The cost ledger's SQL grand total does not tie to the rendered rows' Decimal fold — export blocked",
);

function aiCostTieResult(
  sqlGrandTotal: string,
  decimalFold: string,
): AssertionResult {
  const ok = new Decimal(sqlGrandTotal).eq(new Decimal(decimalFold));
  return {
    id: "ai.cost-tie",
    status: ok ? "PASS" : "FAIL",
    compared: { left: sqlGrandTotal, right: decimalFold },
    detail: ok
      ? undefined
      : bilingual(
          `مجموع سجل التكاليف (${sqlGrandTotal}) لا يطابق طي الصفوف المعروضة (${decimalFold})`,
          `The cost ledger's grand total (${sqlGrandTotal}) does not tie to the rendered rows' fold (${decimalFold})`,
        ),
  };
}

export const aiActivityReportContract = defineReport({
  id: "ai.activity-report",
  version: 1,
  title: bilingual("تقرير نشاط الذكاء الاصطناعي", "AI Activity Report"),
  category: "ai",
  description: bilingual(
    "مراجعة مالك المستأجر لنشاط عائلة الذكاء الاصطناعي خلال فترة: سجل التدقيق الملحق (كل نداء نموذج بفاعله وميزته ومزوده ورموزه ونتيجته) وسجل الاقتراحات المدرجة (قائمة المراجعة الخاصة بقانون الترحيل D-05) وسجل التكاليف الملحق مطوياً لكل ميزة وفترة محاسبية مع المجموع الكلي — كل رقم طية داخل الاستعلام من السجلات نفسها، ونتائج النداءات تُثبت قانون المفردات المغلقة على الصفوف المقروءة",
    "The tenant owner's review of the AI family's activity over a period: the append-only audit ledger (every model call's actor, feature, provider/model, tokens, and disposition), the staged-suggestions register (the D-05 staging law's own review board), and the append-only cost ledger folded per (feature, accounting period) with the grand total — every figure a fold inside the query from the registers' own rows, the dispositions proving the closed-vocabulary law over the read rows",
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
  requiredPermission: "ai.audit.view",
  dataSources: [
    source(
      "ai",
      "AiActivityQueriesService.aiActivityQueries (the module's own three registers — the bounded audit ledger + the bounded staged suggestions + the per-(feature, period) cost folds with the grand total, all folded inside the SQL — the DATA-SLOT law; zero parallel computation)",
      ["ai_interactions", "ai_suggestions", "ai_cost_ledgers"],
      "سجلات الذكاء الاصطناعي الثلاثة: سجل التدقيق الملحق وسجل الاقتراحات المدرجة وسجل التكاليف الملحق — قراءة السجلات نفسه مع طيات التكلفة داخل الاستعلام",
      "The AI family's three registers: the append-only audit ledger, the staged-suggestions register, and the append-only cost ledger — the registers' own read with the cost folds inside the query",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["feature"],
    measures: [
      { id: "calls", kind: "count", source: "ai_cost_ledgers" },
      { id: "costAmount", kind: "sum", source: "ai_cost_ledgers.cost_amount" },
    ],
    sorting: [{ by: "periodStart", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [AI_DISPOSITION_VOCABULARY, AI_COST_TIE],
  run: async (_ctx, params) => {
    const { aiActivityQueries } = reportingServices();
    const read = await aiActivityQueries.aiActivityQueries({
      dateFrom: params.dateFrom!,
      dateTo: params.dateTo!,
    });
    const featureKeys = [...new Set(read.costByFeature.rows.map((row) => row.feature))];
    // The Decimal fold — JS floats never touch a money fold (the
    // W-185 scale-honesty law; the season-comparison precedent's own
    // 4dp ROUND_HALF_UP shape).
    const costFold = read.costByFeature.rows
      .reduce((sum, row) => sum.plus(new Decimal(row.costAmount)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    return {
      columns: [
        col("feature", "الميزة", "Feature"),
        col("periodStart", "بداية الفترة المحاسبية", "Accounting period start", "date"),
        qtyCol("calls", "النداءات", "Calls"),
        qtyCol("tokensIn", "رموز الدخل", "Input tokens"),
        qtyCol("tokensOut", "رموز الخروج", "Output tokens"),
        moneyCol("costAmount", "التكلفة", "Cost"),
      ],
      groups: featureKeys.map((feature) => ({
        key: feature,
        label: bilingual(feature, feature),
      })),
      rows: read.costByFeature.rows.map((row) => ({
        key: `${row.feature}:${row.periodStart}`,
        groupKey: row.feature,
        values: {
          feature: row.feature,
          periodStart: row.periodStart,
          calls: row.calls,
          tokensIn: row.tokensIn,
          tokensOut: row.tokensOut,
          costAmount: row.costAmount,
        },
      })),
      totals: [
        {
          id: "interactions-total",
          label: bilingual("إجمالي النداءات المسجلة في الفترة", "Total interactions recorded in the period"),
          amount: String(read.interactions.count),
          kind: "sum",
        },
        {
          id: "suggestions-rendered",
          label: bilingual("الاقتراحات المعروضة", "Suggestions rendered"),
          amount: String(read.suggestions.length),
          kind: "sum",
        },
        {
          id: "calls-total",
          label: bilingual("إجمالي النداءات المفوترة", "Total billed calls"),
          amount: String(
            read.costByFeature.rows.reduce((sum, row) => sum + row.calls, 0),
          ),
          kind: "sum",
        },
        {
          id: "tokens-in-total",
          label: bilingual("إجمالي رموز الدخل", "Total input tokens"),
          amount: String(
            read.costByFeature.rows.reduce((sum, row) => sum + row.tokensIn, 0),
          ),
          kind: "sum",
        },
        {
          id: "tokens-out-total",
          label: bilingual("إجمالي رموز الخروج", "Total output tokens"),
          amount: String(
            read.costByFeature.rows.reduce((sum, row) => sum + row.tokensOut, 0),
          ),
          kind: "sum",
        },
        {
          id: "cost-grand-total",
          label: bilingual("المجموع الكلي للتكلفة", "Cost grand total"),
          // The Decimal fold — JS floats never touch a money fold (the
          // W-185 scale-honesty law).
          amount: costFold,
          kind: "sum",
        },
      ],
      assertionResults: [
        aiDispositionVocabularyResult(read.interactions.rows),
        aiCostTieResult(read.costByFeature.grandTotal, costFold),
      ],
      notes: [
        bilingual(
          "سجلا التدقيق والاقتراحات يُقرآن بنافذة وقت التسجيل (created_at) الشاملة للطرفين، وسجل التكاليف يُطوى على محور الفترة المحاسبية الخاصة به (period_start) — الفترة شاملة للطرفين: من dateFrom إلى dateTo",
          "The audit and suggestion registers ride the inclusive created_at window; the cost ledger folds on its own accounting-period axis (period_start) — the period inclusive on both edges: dateFrom through dateTo",
        ),
        bilingual(
          "السجلان الخام يُعرضان بحد ٥٠٠ صف أحدث أولاً — إجمالي النداءات هو العدد الكامل داخل الفترة (لا يُخفّض السجل المعروض حجم السجل الذي يلخصه)، وإجمالي الاقتراحات هو العدد المعروض الصادق",
          "The two raw registers render at the disclosed 500-row cap, newest first — the interactions total is the FULL in-window count (the rendered board never under-reports the ledger it summarizes), the suggestions total the honest rendered count",
        ),
      ],
    };
  },
});
