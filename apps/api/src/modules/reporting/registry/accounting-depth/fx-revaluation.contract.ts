import { z } from "zod";

import { assertDecl, bilingual, col, defineReport, drill, ISO_DATE, LOCALE, moneyCol, source } from "../kit";
import { fxRevaluationLines } from "./depth-queries";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04; REPORT_CATALOG's PHASE-053
 * row): `accounting.fx-revaluation` — the revaluation runs register
 * with the runs' own lines VERBATIM (per-account per-currency
 * balanceBase/rate/revaluedBase/unrealizedBase/hedgeOffsetBase — the
 * engine's own stamps, never recomputed), the reversal period named,
 * and the G-68 balancing carried as a BLOCK-ON-FAIL assertion: per
 * run the Σ signed unrealized is zero (the journal the run posts
 * balances — the golden's own law surfaced at the register).
 *
 * Permission `accounting.revaluation.run` (matrix §3.30 — the §12
 * module-register reuse rule — the same key the runs routes ride).
 */

const G68_BALANCE = assertDecl(
  "fx-g68-zero-sum",
  "Per run the Σ signed unrealized is zero (G-68 — the journal the run posts balances)",
  "مجموع الفروق الموقّعة غير الصفرية لكل تشغيل ليس صفراً (G-68)",
  "A run's Σ signed unrealized is not zero (G-68)",
);

export const accountingFxRevaluationContract = defineReport({
  id: "accounting.fx-revaluation",
  version: 1,
  title: bilingual("إعادة تقييم العملات", "FX Revaluation"),
  category: "financial",
  description: bilingual(
    "سجل تشغيلات إعادة تقييم العملات بسطورها: لكل حساب وعملة الرصيد الأساسي والسعر والقيمة المعاد تقييمها والفرح غير المحقق وإزاحة التحوط — أرقام المحرك نفسها، مع ربط G-68 الحاجز للتصدير (مجموع الفروق الموقعة لكل تشغيل صفر)",
    "The FX revaluation runs register with its lines: per account per currency the base balance, the rate, the revalued figure, the unrealized difference and the hedge offset — the engine's own stamps, with the G-68 block-on-fail tie (each run's Σ signed unrealized is zero)",
  ),
  parameters: z.object({
    dateFrom: ISO_DATE.optional(),
    dateTo: ISO_DATE.optional(),
    locale: LOCALE,
  }),
  requiredPermission: "accounting.revaluation.run",
  dataSources: [
    source(
      "accounting",
      "fxRevaluationLines (the W-54 runs register + the runs' own lines — the engine's own stamps, zero parallel computation)",
      ["fx_revaluation_runs", "fx_revaluation_lines", "fx_hedge_contracts"],
      "سجل التشغيلات وسطورها كما كتبها المحرك",
      "The runs register and its lines as the engine wrote them",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "forbidden", branches: "fixed-all" },
  aggregation: {
    groupBy: ["runNo"],
    measures: [{ id: "unrealizedBase", kind: "sum" }],
    sorting: [{ by: "runDate", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: true },
  freshness: { semantics: "current", cacheTtlSeconds: 60, invalidationEvents: ["fx-revaluation.posted"] },
  assertions: [G68_BALANCE],
  drillTargets: [
    drill("accountId", "/accounting/gl", "دفتر الأستاذ", "General ledger", "accounting.journal_entries.view"),
  ],
  run: async (_ctx, _params) => {
    const lines = await fxRevaluationLines();
    // The G-68 fold: per run the Σ signed unrealized (a plain fold over
    // the engine's own recorded strings — the golden's own law).
    const byRun = new Map<string, number>();
    let g68Ok = true;
    for (const line of lines) {
      const signed =
        line.unrealizedDirection === "DEBIT"
          ? Number(line.unrealizedBase)
          : -Number(line.unrealizedBase);
      byRun.set(line.runId, (byRun.get(line.runId) ?? 0) + signed);
    }
    for (const sum of byRun.values()) {
      if (Math.abs(sum) > 1e-9) {
        g68Ok = false;
      }
    }
    return {
      columns: [
        col("runNo", "التشغيل", "Run"),
        col("runDate", "التاريخ", "Date", "date"),
        col("runStatus", "الحالة", "Status", "status"),
        col("accountId", "الحساب", "Account"),
        col("currencyCode", "العملة", "CCY"),
        moneyCol("balanceBase", "الرصيد (أساس)", "Balance (base)"),
        col("rate", "السعر", "Rate", "qty"),
        moneyCol("revaluedBase", "المعاد تقييمه", "Revalued"),
        moneyCol("unrealizedBase", "غير المحقق", "Unrealized"),
        col("unrealizedDirection", "الاتجاه", "Direction", "status"),
        moneyCol("hedgeOffsetBase", "إزاحة التحوط", "Hedge offset"),
      ],
      groups: [],
      rows: lines.map((line) => ({
        key: line.runId + ":" + line.accountId + ":" + line.currencyCode,
        values: {
          runNo: line.runNo,
          runDate: line.runDate,
          runStatus: line.runStatus,
          accountId: line.accountId,
          currencyCode: line.currencyCode,
          balanceBase: line.balanceBase,
          rate: line.rate,
          revaluedBase: line.revaluedBase,
          unrealizedBase: line.unrealizedBase,
          unrealizedDirection: line.unrealizedDirection,
          hedgeOffsetBase: line.hedgeOffsetBase,
        },
      })),
      totals: [
        { id: "runs", kind: "sum", label: bilingual("تشغيلات", "runs"), amount: String(byRun.size) },
        { id: "lines", kind: "sum", label: bilingual("سطور", "lines"), amount: String(lines.length) },
      ],
      assertionResults: [
        {
          id: "fx-g68-zero-sum",
          status: g68Ok ? "PASS" : "FAIL",
          detail: g68Ok
            ? undefined
            : bilingual("تشغيل غير متوازن — راجع G-68", "An unbalanced run — check G-68"),
        },
      ],
      notes: [
        bilingual(
          "السياسة الافتراضية إيقاف التشغيل حتى يفعّل المستأجر المحرك (قاعدة الإعداد)؛ إزاحة التحوط جزء سطر التشغيل نفسه",
          "The default policy stays OFF until a tenant enables the engine (the settings key); the hedge offset rides the run line itself",
        ),
      ],
    };
  },
});
