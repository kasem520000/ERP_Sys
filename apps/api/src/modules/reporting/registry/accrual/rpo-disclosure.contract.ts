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
  qtyCol,
  source,
} from "../kit";
import { rpoDisclosure } from "./accrual-queries";

/**
 * PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21) ·
 * `sales.rpo-disclosure` — the remaining-performance-obligation
 * disclosure (IFRS 15 · L2-17): the transaction price allocated to
 * UNSATISFIED obligations with the expected timing — the W-328
 * derivation engine's own `rpo()` fold rendered VERBATIM: per contract,
 * over its obligation schedules' PENDING grid slices (the weighted
 * rules' named obligations one per row with their allocated amounts and
 * due periods; the ratably rule's single over-time obligation whose
 * pending slices ARE its remaining satisfaction ladder). Every figure
 * the derivation's own fold (the DATA-SLOT law, zero parallel
 * computation — never a mutated column, never a re-derived number).
 *
 * THE OBLIGATION TIE (the fold's own conservation law): per contract Σ
 * the obligations' remaining amounts = the contract's rpoTotal EXACTLY
 * at 4dp HALF_UP — re-proven over the rendered rows at render time (the
 * `sales.rpo-obligation-tie` block-on-fail assertion — the register
 * never fabricates a tie).
 *
 * THE HONEST TIMING LAW: an overdue unsatisfied slice keeps its past
 * period honestly (never a fabricated future) — the pending grid's own
 * due dates are the disclosure's own timing axis.
 *
 * Permission `sales.contract-balances.read` (the 0270-seeded family
 * key, the §12 module-register reuse rule — the same key the RPO routes
 * ride; NO new key).
 */

const OBLIGATION_TIE = assertDecl(
  "sales.rpo-obligation-tie",
  "Every rendered contract's obligations' remaining amounts sum to its rpoTotal at 4dp — the W-328 fold's own conservation law re-proven over the rendered rows (never a fabricated tie)",
  "مجموع متبقي الالتزامات لا يطابق إجمالي الالتزامات المتبقية للعقد — التصدير محجوب",
  "The obligations' remaining sum does not equal the contract's RPO total — export blocked",
);

/** The tie fold over the rendered contracts. */
export function rpoObligationTieResult(
  contracts: readonly { readonly code: string; readonly rpoTotal: string; readonly obligations: readonly { readonly remainingAmount: string }[] }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const contract of contracts) {
    const left = contract.obligations
      .reduce((sum, row) => sum.plus(new Decimal(row.remainingAmount)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const right = new Decimal(contract.rpoTotal)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    if (left !== right) {
      offenders.push(`${contract.code}:${left}!=${right}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "sales.rpo-obligation-tie",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `عقود تخالف قانون الربط: ${offenders.join("، ")}`,
          `Contracts violating the tie law: ${offenders.join(", ")}`,
        ),
  };
}

export const salesRpoDisclosureContract = defineReport({
  id: "sales.rpo-disclosure",
  version: 1,
  title: bilingual(
    "إفصاح الالتزامات المتبقية (RPO)",
    "Remaining-Performance-Obligations (RPO) Disclosure",
  ),
  category: "sales",
  plane: "tenant",
  description: bilingual(
    "إفصاح الالتزامات غير المنجزة (IFRS 15): سعر الصفقة المخصص للالتزامات غير المتبقية مع التوقيت المتوقع — طية محرك الاشتقاق نفسها لكل عقد على شرائح شبكته المعلقة: القواعد المرجحة (المعالم والتسليمات) بواجب مسمّى لكل صف بمبلغه المخصص وفترة استحقاقه، وقاعدة التوزيع الزمني بواجب واحد تعرض شرائحه المعلقة كسلّم الإشباع؛ التوقيت من تواريخ الشبكة نفسها — والقِطع المتأخرة غير المنجزة تحتفظ بفترتها الماضية بصدق، وربط المجموع (مجموع متبقي الواجبات = إجمالي الالتزامات المتبقية) يُعاد إثباته على الصفوف المعروضة",
    "The unsatisfied-obligations disclosure (IFRS 15): the transaction price allocated to remaining obligations with the expected timing — the derivation engine's own fold per contract over its schedules' PENDING slices: the weighted rules (milestones/deliverables) render one named obligation per row with its allocated amount and due period, the ratably rule one over-time obligation whose pending slices render as its satisfaction ladder; the timing is the grid's own due dates — an overdue unsatisfied slice keeps its past period honestly, and the obligation tie (Σ the obligations' remaining = the RPO total) is re-proven over the rendered rows",
  ),
  parameters: z.object({ locale: LOCALE }),
  requiredPermission: "sales.contract-balances.read",
  dataSources: [
    source(
      "contract_balances",
      "rpoDisclosure (the W-328 ContractBalancesService.rpo fold — the recognition + deferred obligation grids' own pending slices with the contract briefs, the DATA-SLOT law, zero parallel computation)",
      ["allocation_schedules", "allocation_schedule_lines", "service_contracts", "contract_balances"],
      "طية الالتزامات غير المنجزة كما حسبها محرك الاشتقاق",
      "The unsatisfied-obligation fold as the derivation engine computed it",
    ),
  ],
  scopeRules: { asOf: "forbidden", dateRange: "optional" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["obligationShape"],
    measures: [{ id: "remaining", kind: "sum", source: "allocation_schedule_lines" }],
    sorting: [{ by: "contractNo", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [OBLIGATION_TIE],
  run: async (_ctx, _params) => {
    const read = await rpoDisclosure();

    const rows = read.contracts.flatMap((contract) =>
      contract.obligations.map((obligation) => ({
        key: `${contract.contractId}:${obligation.scheduleId}:${obligation.label}`,
        groupKey: obligation.obligationShape,
        values: {
          contractNo: contract.contractNo ?? contract.contractId.slice(0, 8),
          contractTitle: contract.contractTitle,
          obligationLabel: obligation.label,
          obligationShape: obligation.obligationShape,
          scheduleCode: obligation.scheduleCode,
          scheduleKind: obligation.scheduleKind,
          rule: obligation.rule,
          remainingAmount: obligation.remainingAmount,
          currencyCode: contract.currencyCode,
          timing: obligation.expectedTiming.map((slice) => slice.periodKey).join(" · "),
          timingSlices: String(obligation.expectedTiming.length),
        },
      })),
    );

    return {
      columns: [
        col("contractNo", "رقم العقد", "Contract no"),
        col("contractTitle", "العقد", "Contract"),
        col("obligationLabel", "الواجب", "Obligation"),
        col("obligationShape", "الشكل", "Shape"),
        col("scheduleCode", "رمز الجدول", "Schedule code"),
        col("rule", "القاعدة", "Rule"),
        moneyCol("remainingAmount", "المتبقي", "Remaining amount"),
        col("currencyCode", "العملة", "Currency"),
        col("timing", "التوقيت المتوقع", "Expected timing"),
        qtyCol("timingSlices", "عدد الفترات", "Periods count"),
      ],
      groups: [
        { key: "OBLIGATION", label: bilingual("واجب مسمّى", "Named obligation") },
        { key: "OVER_TIME_WINDOW", label: bilingual("نافذة زمنية", "Over-time window") },
      ],
      rows,
      totals: [
        {
          id: "contracts-count",
          label: bilingual("عدد العقود المعروضة", "Contracts rendered"),
          amount: String(read.totals.contractsCount),
          kind: "sum",
        },
        {
          id: "rpo-grand-total",
          label: bilingual("إجمالي الالتزامات المتبقية", "RPO grand total"),
          amount: read.totals.rpoTotal,
          kind: "sum",
        },
      ],
      assertionResults: [
        rpoObligationTieResult(
          read.contracts.map((contract) => ({
            code: contract.contractNo ?? contract.contractId.slice(0, 8),
            rpoTotal: contract.rpoTotal,
            obligations: contract.obligations,
          })),
        ),
      ],
      notes: [
        bilingual(
          "التوقيت المتوقع من تواريخ الشبكة المعلقة نفسها — والقِطع المتأخرة غير المنجزة تحتفظ بفترتها الماضية بصدق، لا مستقبل مختلق",
          "The expected timing is the pending grids' own due dates — an overdue unsatisfied slice keeps its past period honestly, never a fabricated future",
        ),
        bilingual(
          "عقد المركز الصفري (المعترف = المفوتر) لا ينشئ واجبات متبقية — غيابه هو الإفصاح، لا صف مختلق؛ والقيم الصفرية المعروضة من طية المحرك نفسها",
          "A zero-position contract (recognized = billed) creates no remaining obligations — its absence IS the disclosure, never a fabricated row; and the rendered zero figures are the engine fold's own",
        ),
      ],
    };
  },
});
