/**
 * PHASE-063 (W-235 — T-05, DF-03): THE REPORT PRINT'S TAFQEET
 * COMPOSITION — the bottom-line narration selection for the a4-report
 * print plane (the plan's own reports surface), PURE and unit-tested:
 *
 * - The LAST check-kind total is the report's own money bottom line
 *   (the contract's balance-check row); a report with NO check total
 *   carries no money bottom line, so NO narration is fabricated.
 * - The flag gate (localization.tafqeet — the tenant off-switch) is
 *   the caller's own read; the fail-closed document boundary (the
 *   typed narrator refusals → the absent line) is tafqeetPrintLine's
 *   own law — the report print itself NEVER breaks.
 */
import type { PrintTafqeet } from "@erp/ui/print";

import { tafqeetPrintLine } from "../../localization/application/tafqeet-print";

export interface ReportBottomLineInput {
  /** The stored run's totals rows (kind: "sum" | "check"). */
  readonly totals: readonly { readonly amount: string; readonly kind: string }[];
  /** The run's own base currency (the stored envelope's formatting). */
  readonly baseCurrency: string;
  /** The localization.tafqeet entitlement verdict (the tenant
   * off-switch) — the controller's own read. */
  readonly tafqeetEntitled: boolean;
}

/** The report print's bottom-line narration — undefined whenever the
 * honest floor applies (unflagged · no check total · a typed narrator
 * refusal), never a fabricated line. */
export function reportBottomLineTafqeet(input: ReportBottomLineInput): PrintTafqeet | undefined {
  if (!input.tafqeetEntitled) {
    return undefined;
  }
  const checkTotals = input.totals.filter((total) => total.kind === "check");
  const bottomLine = checkTotals[checkTotals.length - 1];
  if (bottomLine === undefined) {
    return undefined;
  }
  const line = tafqeetPrintLine(bottomLine.amount, input.baseCurrency);
  return line === null ? undefined : line;
}
