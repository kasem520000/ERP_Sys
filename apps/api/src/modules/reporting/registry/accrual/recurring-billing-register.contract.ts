import { z } from "zod";

import type { AssertionResult } from "../../application/contract";
import {
  LOCALE,
  assertDecl,
  bilingual,
  col,
  defineReport,
  source,
} from "../kit";
import { recurringBillingRegister } from "./accrual-queries";

/**
 * PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21) ·
 * `sales.recurring-billing-register` — the recurring-billing register:
 * the W-325 generic recurring-invoice machinery's own walk — the
 * template register (the code + the customer + the cycle + the validity
 * window + the next-run cursor + the status ladder) JOINED with the
 * append-only runs ledger (each run a period's permanent fact: the
 * outcome · the generated invoice link · the typed error · the ran-at
 * axis), one row per run with its template brief — every figure the
 * store's own reads (the DATA-SLOT law, zero parallel computation; the
 * bounded register law's disclosed 500-row runs cap).
 *
 * THE OUTCOME VOCABULARY (the 0268 §2 CHECK ladder): every rendered
 * run's outcome sits in the closed set (GENERATED / SKIPPED / FAILED /
 * LOCKED) and every template's status in its own closed ladder (DRAFT /
 * ACTIVE / PAUSED / RETIRED) — the register's own CHECK domains
 * re-proven over the rendered rows (the
 * `sales.recurring-outcome-vocabulary` block-on-fail assertion).
 *
 * THE EXACTLY-ONCE LAW (BR-117's own family — the contract_invoices
 * pattern generalized): the generation is idempotent per period key; a
 * replayed period renders the standing SKIPPED row naming the standing
 * invoice (never a second invoice — the register's own evidence).
 *
 * Permission `sales.recurring.manage` (the 0270-seeded family key, the
 * §12 module-register reuse rule — the same key the recurring routes
 * ride; NO new key).
 */

const RUN_OUTCOMES: readonly string[] = ["GENERATED", "SKIPPED", "FAILED", "LOCKED"];
const TEMPLATE_STATUSES: readonly string[] = ["DRAFT", "ACTIVE", "PAUSED", "RETIRED"];

const OUTCOME_VOCABULARY = assertDecl(
  "sales.recurring-outcome-vocabulary",
  "Every rendered run obeys the 0268 §2 closed outcome ladder (GENERATED/SKIPPED/FAILED/LOCKED) and every template its status ladder (DRAFT/ACTIVE/PAUSED/RETIRED) — the register's own CHECK domains re-proven over the read",
  "تشغيل أو قالب خارج المفردات المغلقة للنتائج (0268) — التصدير محجوب",
  "A run or template outside the 0268 closed outcome/status vocabulary — export blocked",
);

/** The vocabulary fold over the rendered rows. */
export function outcomeVocabularyResult(
  runs: readonly { readonly outcome: string }[],
  templates: readonly { readonly status: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const run of runs) {
    if (!RUN_OUTCOMES.includes(run.outcome)) {
      offenders.push(`run:${run.outcome}`);
    }
  }
  for (const template of templates) {
    if (!TEMPLATE_STATUSES.includes(template.status)) {
      offenders.push(`template:${template.status}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "sales.recurring-outcome-vocabulary",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `صفوف تخالف المفردات المغلقة: ${offenders.join("، ")}`,
          `Rows violating the closed vocabulary: ${offenders.join(", ")}`,
        ),
  };
}

export const salesRecurringBillingRegisterContract = defineReport({
  id: "sales.recurring-billing-register",
  version: 1,
  title: bilingual("سجل الفوترة المتكررة", "Recurring-Billing Register"),
  category: "sales",
  plane: "tenant",
  description: bilingual(
    "سجل التجارة المتكررة: قوالب الفواتير المتكررة العامة (الرمز والعميل والدورة والصلاحية ومؤشر التنفيذ القادم وسُلّم الحالة) موصولة بسجل التشغيلات الإضافي — كل تشغيل حقيقة دائمة للفترة بنتيجتها ورابط الفاتورة المولّدة وخطئها النمطي ومحور وقت التنفيذ؛ التوليد عناية مرة واحدة لكل مفتاح فترة والتشغيل المتزامن تجاوز رشيق (نمط contract_invoices) — والنتائج خارج المفردة المغلقة (0268) تحجب التصدير",
    "The recurring-commerce register: the generic recurring-invoice templates (the code, the customer, the cycle, the validity window, the next-run cursor, and the status ladder) JOINED with the append-only runs ledger — each run a period's permanent fact with its outcome, the generated invoice link, its typed error, and the ran-at axis; the generation is idempotent per period key with the concurrent double-fire the graceful skip (the contract_invoices pattern) — and any outcome outside the closed 0268 vocabulary blocks the export",
  ),
  parameters: z.object({ locale: LOCALE }),
  requiredPermission: "sales.recurring.manage",
  dataSources: [
    source(
      "sales_recurring",
      "recurringBillingRegister (the W-325 store's own listTemplates + listRuns reads — the register + the append-only runs ledger, the DATA-SLOT law, zero parallel computation)",
      ["recurring_invoice_templates", "recurring_invoice_runs"],
      "قوالب الفوترة المتكررة وسجل تشغيلاتها كما كتبها المحرك",
      "The recurring-billing templates and their runs ledger as the engine wrote them",
    ),
  ],
  scopeRules: { asOf: "forbidden", dateRange: "optional" },
  aggregation: {
    groupBy: ["outcome"],
    measures: [{ id: "runs", kind: "count", source: "recurring_invoice_runs" }],
    sorting: [{ by: "ranAt", dir: "desc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [OUTCOME_VOCABULARY],
  run: async (_ctx, _params) => {
    const { templates, runs } = await recurringBillingRegister();
    const briefs = new Map(templates.map((template) => [template.id, template]));

    return {
      columns: [
        col("periodKey", "الفترة", "Period"),
        col("templateCode", "رمز القالب", "Template code"),
        col("templateName", "اسم القالب", "Template name"),
        col("cycle", "الدورة", "Cycle"),
        col("validity", "الصلاحية", "Validity"),
        col("nextRunDate", "التنفيذ القادم", "Next run"),
        col("templateStatus", "حالة القالب", "Template status"),
        col("outcome", "النتيجة", "Outcome"),
        col("invoiceId", "الفاتورة المولّدة", "Generated invoice"),
        col("ranAt", "وقت التنفيذ", "Ran at"),
        col("error", "الخطأ النمطي", "Typed error"),
      ],
      groups: RUN_OUTCOMES.map((outcome) => ({
        key: outcome,
        label: bilingual(outcome, outcome),
      })),
      rows: runs.map((run) => {
        const brief = briefs.get(run.templateId);
        return {
          key: run.id,
          groupKey: run.outcome,
          values: {
            periodKey: run.periodKey,
            templateCode: brief?.code ?? run.templateId,
            templateName: brief?.name ?? "—",
            cycle: brief?.cycle ?? "—",
            validity: brief === undefined ? "—" : `${brief.startDate} → ${brief.endDate ?? "—"}`,
            nextRunDate: brief?.nextRunDate ?? "—",
            templateStatus: brief?.status ?? "—",
            outcome: run.outcome,
            invoiceId: run.invoiceId ?? "—",
            ranAt: run.ranAt,
            error: run.error ?? "—",
          },
        };
      }),
      totals: [
        {
          id: "templates-count",
          label: bilingual("عدد القوالب", "Templates count"),
          amount: String(templates.length),
          kind: "sum",
        },
        {
          id: "runs-count",
          label: bilingual("عدد التشغيلات المعروضة", "Runs rendered"),
          amount: String(runs.length),
          kind: "sum",
        },
        {
          id: "generated-count",
          label: bilingual("تشغيلات مولّدة لفواتير", "Generated-invoice runs"),
          amount: String(runs.filter((run) => run.outcome === "GENERATED").length),
          kind: "sum",
        },
        {
          id: "failed-count",
          label: bilingual("تشغيلات فاشلة", "Failed runs"),
          amount: String(runs.filter((run) => run.outcome === "FAILED").length),
          kind: "sum",
        },
      ],
      assertionResults: [outcomeVocabularyResult(runs, templates)],
      notes: [
        bilingual(
          "سجل التشغيلات إضافي فقط — كل تشغيل حقيقة دائمة للفترة، وإعادة التوليد صف SKIPPED يسمّي الفاتورة القائمة لا فاتورة ثانية (العناية مرة واحدة BR-117)",
          "The runs ledger is append-only — each run is a period's permanent fact, and a replayed generation renders the SKIPPED row naming the standing invoice, never a second invoice (the exactly-once law, BR-117)",
        ),
        bilingual(
          "السجل يعرض بحد ٥٠٠ صف مُفصَح (قانون السجل المحدود) — القوالب كلها معروضة وسجل التشغيلات مقيد بالحد",
          "The register renders at the disclosed 500-row cap (the bounded register law) — the templates render in full and the runs ledger at the disclosed bound",
        ),
      ],
    };
  },
});
