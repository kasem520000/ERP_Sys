import { z } from "zod";

import { bilingual, col, defineReport, drill, ISO_DATE, LOCALE, moneyCol, source } from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04; REPORT_CATALOG's PHASE-053
 * row): `treasury.cash-position` — the daily cash position's own faces:
 * per account the per-currency posted balance + the pending in/out
 * planes + the expected base (the position service's own arithmetic,
 * zero parallel computation) + the AR/AP open-items face in the footer.
 *
 * Permission `treasury.position.view` (matrix §3.30 — the §12
 * module-register reuse rule).
 */

export const treasuryCashPositionContract = defineReport({
  id: "treasury.cash-position",
  version: 1,
  title: bilingual("المركز النقدي", "Cash Position"),
  category: "treasury",
  description: bilingual(
    "المركز النقدي اليومي: لكل حساب رصيده المرحّل بعملاته والمستحقات الواردة والصادرة (مستوى الأساس) والمرصود — أرقام خدمة المركز نفسها، مع وجه بنود الذمم المفتوحة في التذييل",
    "The daily cash position: per account its posted balance per currency, the pending in/out (base) and the expected figure — the position service's own numbers, with the open items' face in the footer",
  ),
  parameters: z.object({
    asOf: ISO_DATE,
    locale: LOCALE,
  }),
  requiredPermission: "treasury.position.view",
  dataSources: [
    source(
      "treasury",
      "CashPositionService.cashPosition (the W-59 position fold — the posted + pending planes + the open items' face, the service's own arithmetic)",
      ["cash_accounts", "cash_movements", "journal_entries", "journal_lines"],
      "طي خدمة المركز النقدي نفسها",
      "The cash position service's own fold",
    ),
  ],
  scopeRules: { dateRange: "optional", asOf: "required", branches: "fixed-all" },
  aggregation: {
    groupBy: [],
    measures: [{ id: "expectedBase", kind: "sum" }],
    sorting: [{ by: "name", dir: "asc" }],
    zeroSuppression: "none",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "as-of", cacheTtlSeconds: 60, invalidationEvents: ["journal.posted"] },
  assertions: [],
  drillTargets: [
    drill("id", "/treasury/position", "المركز النقدي", "Cash position", "treasury.position.view"),
  ],
  run: async (_ctx, params) => {
    const { positions } = reportingServices();
    const view = await positions.cashPosition({ asOf: params.asOf! });
    return {
      columns: [
        col("name", "الحساب", "Account"),
        col("type", "النوع", "Type", "status"),
        col("currencyCode", "العملة", "CCY"),
        moneyCol("postedBalance", "المرحّل", "Posted"),
        moneyCol("postedBase", "المرحّل (أساس)", "Posted (base)"),
        moneyCol("pendingIn", "وارد مستحق", "Pending in"),
        moneyCol("pendingOut", "صادر مستحق", "Pending out"),
        moneyCol("expectedBase", "المرصود (أساس)", "Expected (base)"),
      ],
      groups: [],
      rows: view.accounts.map((account) => ({
        key: account.id,
        values: {
          name: account.name,
          type: account.type,
          currencyCode: account.currencyCode,
          postedBalance: account.postedBalance,
          postedBase: account.postedBase,
          pendingIn: account.pendingIn === null ? "—" : account.pendingIn.baseDueByAsOf,
          pendingOut: account.pendingOut === null ? "—" : account.pendingOut.baseDueByAsOf,
          expectedBase: account.expectedBase,
        },
      })),
      totals: [
        { id: "postedBase", kind: "sum", label: bilingual("المرحّل (أساس)", "Posted (base)"), amount: view.totals.postedBase },
        { id: "pendingInBase", kind: "sum", label: bilingual("الوارد المستحق", "Pending in"), amount: view.totals.pendingInBase },
        { id: "pendingOutBase", kind: "sum", label: bilingual("الصادر المستحق", "Pending out"), amount: view.totals.pendingOutBase },
        { id: "expectedBase", kind: "sum", label: bilingual("المرصود (أساس)", "Expected (base)"), amount: view.totals.expectedBase },
        { id: "arOpenBase", kind: "sum", label: bilingual("ذمم عملاء مفتوحة", "AR open"), amount: view.totals.arOpenBase },
        { id: "apOpenBase", kind: "sum", label: bilingual("ذمم موردين مفتوحة", "AP open"), amount: view.totals.apOpenBase },
      ],
      assertionResults: [],
      notes: [
        bilingual(
          `العملة الأساسية ${view.baseCurrency}؛ الطائرة المعلقة تستخدم COALESCE(exchange_rate, 1) — لا مجموع مسموم بقيم فارغة`,
          `Base currency ${view.baseCurrency}; the pending plane uses COALESCE(exchange_rate, 1) — never a NULL-poisoned sum`,
        ),
      ],
    };
  },
});
