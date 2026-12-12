/**
 * Public surface of the inventory module (PHASE-060 W-181 — the barrel
 * formalized on the W-178 analytics precedent; DEPENDENCY_RULES §1:
 * "application/ may import other modules' api/ surfaces"): the ONLY
 * shapes other modules' application/ layers may import.
 *
 * THE FIRST cross-module consumer is the sales pricing seam's FORMULA
 * layer (W-181 — MASTER-PLAN D-09: "evaluation = the item's cost (the
 * standard moving-average cost at read time)"). The cost basis is the
 * qty-weighted moving average over the item's on-hand positions —
 * Σ(qty × avg_cost) ÷ Σqty at the ADR-0009 internal cost precision
 * (6dp, half-up — the wac.ts cost6 law), read AT EVALUATION TIME, never
 * a frozen copy; the rule never writes the price-list rows (the
 * price_lists table stays the frozen register — D-09's own letter).
 *
 * An item with NO positive on-hand basis (no positions, or a BR-013
 * net-negative position set) carries NO cost — undefined, and the
 * pricing FORMULA layer renders the honest SKIP (never a fabricated
 * cost). The 026 frozen-standard register (item_standard_costs — L2-12)
 * is NOT this basis: D-09's letter binds the LIVE moving average.
 */

import { Decimal } from "@erp/domain-core";

import { itemStockBasis } from "../infrastructure/inventory.store";

/** The item's standing moving-average cost (6dp) — undefined when the
 * item carries no positive on-hand basis. */
export async function standardItemCost(itemId: string): Promise<string | undefined> {
  const basis = await itemStockBasis(itemId);
  if (basis === undefined) {
    return undefined;
  }
  const qty = new Decimal(basis.totalQty);
  const value = new Decimal(basis.totalValue);
  if (qty.lte(0)) {
    return undefined;
  }
  return value.div(qty).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6);
}
