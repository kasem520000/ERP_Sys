import { Decimal } from "@erp/domain-core";

import * as itemsStore from "../../items/infrastructure/items.store";
import * as distributionStore from "../../distribution/infrastructure/distribution.store";
import * as store from "../infrastructure/sales.store";
import { OrderLineInvalidError } from "../domain/sales-errors";

/**
 * Sales-side price resolution (PHASE-012; BR-003 precedence, widened with
 * the PHASE-017 tier level):
 *
 *   1. SALES_PRICE_LIST — the customer's assigned list (partners.
 *      price_list_id where the list kind = 'SALE'), tier rows resolve by
 *      qty (highest min_qty ≤ qty).
 *   2. TIER_PRICE_LIST — the customer's assigned customer tier's list
 *      (partners.customer_tier_id → customer_tiers.price_list_id,
 *      PHASE-017 §2 item 8) when both the tier and its list are ACTIVE.
 *   3. BASE_PRICE — the item's reference base price.
 *   4. MANUAL — explicit unit price with provenance (price_source records
 *      the level that produced the number; overrides allowed within the
 *      sales.price_override_allowed policy, BR-002 ceilings enforced at
 *      the document level). Tier resolution NEVER overrides an explicitly
 *      quoted price — the resolve only produces defaults, and a manual
 *      quote always travels with its own unitPrice.
 *
 * Deterministic and side-effect free: identical inputs → identical outputs.
 * (The branch-default level of the full BR-003 chain lives in the
 * items-side PriceListService.resolvePrice — sale documents resolve through
 * this seam.)
 */

export type SalesPriceSource =
  | "SALES_PRICE_LIST"
  | "TIER_PRICE_LIST"
  | "BASE_PRICE"
  | "MANUAL"
  // PHASE-060 (W-180 — T-07, D-08): the contract-agreement layer — the
  // precedence ladder's own top level (the trace's vocabulary).
  | "PRICE_AGREEMENT"
  // PHASE-060 (W-181 — T-08, D-09): the formula layer — the price_list_rules
  // evaluated on the customer's current list (cost + margin/markup +
  // rounding at read time).
  | "PRICE_FORMULA";

export interface ResolvedSalesPrice {
  readonly unitPrice: string;
  readonly source: SalesPriceSource;
  readonly priceListId: string | null;
}

const PRICE_RE = /^\d+(\.\d{1,6})?$/;

export async function resolveSalesPrice(input: {
  customerId: string;
  itemId: string;
  qty: string;
}): Promise<ResolvedSalesPrice> {
  const customer = await store.findCustomerById(input.customerId);
  if (customer === undefined) {
    throw new OrderLineInvalidError(`customer ${input.customerId} does not exist in this tenant`);
  }
  const item = await itemsStore.findItemById(input.itemId);
  if (item === undefined) {
    throw new OrderLineInvalidError(`item ${input.itemId} does not exist in this tenant`);
  }
  // Soft-deleted master data = ITEM_INACTIVE vocabulary (CONFLICT_
  // RESOLUTION §3; PHASE-020 C-11 — same trues-up as requireSellableItem).
  if (item.deletedAt !== null) {
    const { ItemInactiveError } = await import("../domain/sales-errors");
    throw new ItemInactiveError(input.itemId);
  }

  // Level 1: the customer's assigned SALES price list.
  if (customer.priceListId !== null) {
    const list = await itemsStore.findPriceListById(customer.priceListId);
    if (list !== undefined && list.status === "ACTIVE" && list.kind === "SALE") {
      const tier = await itemsStore.resolvePriceListTier(customer.priceListId, item.id, input.qty);
      if (tier.row !== undefined) {
        return {
          unitPrice: tier.row.unitPrice,
          source: "SALES_PRICE_LIST",
          priceListId: customer.priceListId,
        };
      }
    }
  }

  // Level 2 (PHASE-017 §2 item 8 / BR-003): the customer's TIER price list —
  // partners.customer_tier_id → customer_tiers.price_list_id, only when the
  // tier AND its list are ACTIVE (the read is the distribution store's
  // read-only findPartnerTier). Tier resolution never overrides an
  // explicitly quoted price: callers only consult this resolve for DEFAULT
  // pricing (manual quotes carry their own unitPrice; the approval
  // staleness gate re-resolves through this same level, so tier-aware
  // drafts stay consistent when price_override_allowed is false).
  const customerTier = await distributionStore.findPartnerTier(input.customerId);
  if (customerTier !== undefined && customerTier.status === "ACTIVE" && customerTier.priceListId !== null) {
    const tierList = await itemsStore.findPriceListById(customerTier.priceListId);
    if (tierList !== undefined && tierList.status === "ACTIVE" && tierList.kind === "SALE") {
      const tierRow = await itemsStore.resolvePriceListTier(customerTier.priceListId, item.id, input.qty);
      if (tierRow.row !== undefined) {
        return {
          unitPrice: tierRow.row.unitPrice,
          source: "TIER_PRICE_LIST",
          priceListId: customerTier.priceListId,
        };
      }
    }
  }

  // Level 3: the item's reference base price.
  if (item.basePrice !== null && Number(item.basePrice) > 0) {
    return { unitPrice: item.basePrice, source: "BASE_PRICE", priceListId: null };
  }

  // Level 4: manual (the caller must supply the price explicitly).
  return { unitPrice: "0", source: "MANUAL", priceListId: null };
}

/** Canonical 4-dp net for a sales line (qty × unit price − discount, half-up). */
export function salesLineNetAmount(qty: string, unitPrice: string, discountAmount: string): string {
  if (!PRICE_RE.test(qty) || !PRICE_RE.test(unitPrice) || !/^\d+(\.\d{1,4})?$/.test(discountAmount)) {
    throw new OrderLineInvalidError(
      `line qty/price/discount must be decimals: ${qty} × ${unitPrice} − ${discountAmount}`,
    );
  }
  const gross = new Decimal(qty).times(new Decimal(unitPrice));
  const net = gross.minus(new Decimal(discountAmount));
  if (net.lt(0)) {
    throw new OrderLineInvalidError(
      `line discount ${discountAmount} exceeds the gross ${gross.toFixed(4)} (BR-008: free goods are zero-price lines, never negative)`,
    );
  }
  return net.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

// -- PHASE-060 (W-180 — T-07, D-08): THE RESOLUTION PRECEDENCE ENGINE ------------

/** D-08's ladder layers — the trace's own vocabulary. */
export type SalesPriceLayer =
  | "AGREEMENT"
  | "CHANNEL_PRICE"
  // PHASE-060 (W-181 — T-08, D-08/D-09): the formula layer — D-08's own
  // level (3): "the formula price list (the price_list_rules evaluated on
  // the customer's current list)".
  | "FORMULA"
  | "CUSTOMER_LIST"
  | "TIER_LIST"
  | "BASE_PRICE";

/** One breadcrumb step: the layer's candidate + the outcome (the winner's
 * basis or the rejection's reason — the recomputation evidence). */
export interface ResolutionTraceStep {
  layer: SalesPriceLayer;
  outcome: "WIN" | "SKIP";
  unitPrice: string | null;
  reason: string;
}

/** The traced resolution (D-08: the winner + the FULL trace). */
export interface ResolvedSalesPriceTraced extends ResolvedSalesPrice {
  readonly trace: readonly ResolutionTraceStep[];
  readonly agreementId: string | null;
}

// -- PHASE-060 (W-181 — T-08, D-09): THE FORMULA EVALUATOR ------------------

/** The rule's math shape (D-09) — the store's PriceRuleRow satisfies it
 * structurally; the preview route + the engine + the golden suite share
 * THIS derivation (the preview-parity law). */
export interface PriceRuleMath {
  readonly ruleKind: "COST_PLUS_MARGIN" | "FIXED_MARKUP";
  readonly marginPercent: string | null;
  readonly markupAmount: string | null;
  readonly rounding: "NONE" | "UP" | "DOWN" | "NEAREST";
  readonly roundingPrecision: number;
}

/**
 * THE PURE FORMULA (D-09: «evaluation = the item's cost → + margin →
 * rounding»): COST_PLUS_MARGIN = cost × (1 + margin/100); FIXED_MARKUP
 * = cost + markup; then the tenant's rounding at 0..6dp — NONE keeps
 * the ADR-0009 internal cost precision (6dp half-up — no additional
 * tenant rounding), UP/DOWN/NEAREST round away/toward/half-up to the
 * configured precision. Canonical decimal-string in/out; deterministic
 * (the preview-parity law: the SAME function the engine freezes into
 * the document, never a second implementation).
 */
export function evaluatePriceRule(rule: PriceRuleMath, cost: string): string {
  const costDecimal = new Decimal(cost);
  const raw =
    rule.ruleKind === "COST_PLUS_MARGIN"
      ? costDecimal.times(new Decimal(rule.marginPercent ?? "0").div(100).plus(1))
      : costDecimal.plus(new Decimal(rule.markupAmount ?? "0"));
  if (rule.rounding === "NONE") {
    return raw.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6);
  }
  const mode =
    rule.rounding === "UP" ? Decimal.ROUND_UP : rule.rounding === "DOWN" ? Decimal.ROUND_DOWN : Decimal.ROUND_HALF_UP;
  return raw
    .toDecimalPlaces(rule.roundingPrecision, mode)
    .toFixed(Math.max(0, Math.min(6, rule.roundingPrecision)));
}

/**
 * THE RESOLUTION PRECEDENCE ENGINE (D-08 — the phase doc §2 item 6):
 * for a (customer, item, date, channel, qty) probe:
 *
 *   1. AGREEMENT — the ACTIVE price_agreements whose customer axis
 *      matches (the partner itself OR its tier family), the item
 *      matches, the window covers the date, the qty bounds fit, the
 *      channel axis fits (a NULL-channel agreement covers every
 *      channel): the HIGHEST priority wins; ties break by the
 *      partner-over-tier specificity, then the newest valid_from.
 *   2. CHANNEL_PRICE — the probe channel's linked price list (the
 *      sales_channels registry's per-channel price axis, D-10), the
 *      list's tier rows resolving by qty.
 *   3. FORMULA (W-181 — D-09) — the price_list_rules evaluated on the
 *      CUSTOMER'S CURRENT list: the first ACTIVE rule matching the
 *      item's scope in the evaluation order (position ASC, the
 *      item-over-category-over-list specificity tie, the oldest row),
 *      the qty-weighted moving-average cost (the inventory api barrel's
 *      standardItemCost — Σ(qty×avg_cost)÷Σqty at 6dp, read AT
 *      evaluation time) → COST_PLUS_MARGIN (×(1+margin/100)) or
 *      FIXED_MARKUP (+markup) → the tenant's rounding (NONE = the
 *      6dp internal precision | UP | DOWN | NEAREST at 0..6dp). No
 *      list, no matching rule, or no positive on-hand cost → the honest
 *      SKIP. The rule NEVER writes the price-list rows (D-09: the
 *      price_lists table stays the frozen register).
 *   4. CUSTOMER_LIST → TIER_LIST → BASE_PRICE → MANUAL — the EXISTING
 *      BR-003 chain verbatim (resolveSalesPrice — the shared
 *      derivation, never a second implementation).
 *
 * Every layer's candidate + rejection lands in the trace (the
 * breadcrumb D-08 freezes into the quote/order line — 0208's
 * price_trace column). The precedence NEVER silently changes a posted
 * invoice: the resolution runs at QUOTE/ORDER time and is frozen into
 * the document (the posted documents are immutable).
 */
export async function resolveSalesPriceTraced(input: {
  customerId: string;
  itemId: string;
  qty: string;
  salesChannelId?: string | null;
  date?: string;
}): Promise<ResolvedSalesPriceTraced> {
  const channel = input.salesChannelId ?? null;
  const date = input.date ?? new Date().toISOString().slice(0, 10);
  const trace: ResolutionTraceStep[] = [];

  // Level 1: the contract agreements (the customer axis: the partner OR
  // its tier — the distribution store's read-only findPartnerTier, the
  // resolveSalesPrice level-2 precedent).
  const customer = await store.findCustomerById(input.customerId);
  if (customer === undefined) {
    throw new OrderLineInvalidError(`customer ${input.customerId} does not exist in this tenant`);
  }
  const partnerTier = await distributionStore.findPartnerTier(input.customerId);
  const { probeAgreements } = await import("../infrastructure/price-agreement.store");
  const candidates = await probeAgreements({
    partnerId: input.customerId,
    customerTierId: partnerTier?.id ?? null,
    itemId: input.itemId,
    qty: input.qty,
    date,
    salesChannelId: channel,
  });
  const winner = candidates[0];
  if (winner !== undefined) {
    trace.push({
      layer: "AGREEMENT",
      outcome: "WIN",
      unitPrice: winner.unitPrice,
      reason: `agreement ${winner.agreementNo} (priority ${winner.priority}, ${
        winner.partnerId !== null ? "partner-scoped" : "tier-scoped"
      }, window ${winner.validFrom}…${winner.validTo ?? "open"}, qty ${winner.minQty}…${winner.maxQty ?? "∞"})`,
    });
    for (const loser of candidates.slice(1)) {
      trace.push({
        layer: "AGREEMENT",
        outcome: "SKIP",
        unitPrice: loser.unitPrice,
        reason: `agreement ${loser.agreementNo} loses the precedence (priority ${loser.priority} < ${winner.priority}${
          loser.priority === winner.priority
            ? winner.partnerId !== null && loser.partnerId === null
              ? "; the partner-scoped axis wins the tie"
              : "; the newest valid_from wins the tie"
            : ""
        })`,
      });
    }
    return {
      unitPrice: winner.unitPrice,
      source: "PRICE_AGREEMENT",
      priceListId: null,
      agreementId: winner.id,
      trace,
    };
  }
  trace.push({
    layer: "AGREEMENT",
    outcome: "SKIP",
    unitPrice: null,
    reason: "no in-force agreement matches (the customer axis × item × window × qty bounds × channel)",
  });

  // Level 2: the channel price (the registry's per-channel list — D-10).
  if (channel !== null) {
    const { findChannelById } = await import("../infrastructure/sales-channels.store");
    const channelRow = await findChannelById(channel);
    if (channelRow !== undefined && channelRow.isActive && channelRow.priceListId !== null) {
      const list = await itemsStore.findPriceListById(channelRow.priceListId);
      if (list !== undefined && list.status === "ACTIVE" && list.kind === "SALE") {
        const tier = await itemsStore.resolvePriceListTier(channelRow.priceListId, input.itemId, input.qty);
        if (tier.row !== undefined) {
          trace.push({
            layer: "CHANNEL_PRICE",
            outcome: "WIN",
            unitPrice: tier.row.unitPrice,
            reason: `channel ${channelRow.code}'s list (the tier row at qty ${input.qty})`,
          });
          return {
            unitPrice: tier.row.unitPrice,
            source: "SALES_PRICE_LIST",
            priceListId: channelRow.priceListId,
            agreementId: null,
            trace,
          };
        }
        trace.push({
          layer: "CHANNEL_PRICE",
          outcome: "SKIP",
          unitPrice: null,
          reason: `channel ${channelRow.code}'s list carries no tier row for the item at qty ${input.qty}`,
        });
      } else {
        trace.push({
          layer: "CHANNEL_PRICE",
          outcome: "SKIP",
          unitPrice: null,
          reason: `channel ${channelRow.code}'s linked list is not an ACTIVE SALE list`,
        });
      }
    } else {
      trace.push({
        layer: "CHANNEL_PRICE",
        outcome: "SKIP",
        unitPrice: null,
        reason: channel === null ? "no channel on the probe" : `channel ${channel} carries no linked price list`,
      });
    }
  } else {
    trace.push({
      layer: "CHANNEL_PRICE",
      outcome: "SKIP",
      unitPrice: null,
      reason: "no channel on the probe",
    });
  }

  // Level 3 (W-181 — D-09): THE FORMULA PRICE LIST — the price_list_rules
  // evaluated on the customer's CURRENT list. No list / no matching rule /
  // no positive on-hand cost → the honest SKIP to the chain below.
  const currentList = customer.priceListId;
  if (currentList !== null) {
    const { findFirstMatchingRule } = await import("../infrastructure/price-rule.store");
    const probeItem = await itemsStore.findItemById(input.itemId);
    if (probeItem === undefined) {
      throw new OrderLineInvalidError(`item ${input.itemId} does not exist in this tenant`);
    }
    const rule = await findFirstMatchingRule(currentList, input.itemId, probeItem.categoryId);
    if (rule !== undefined) {
      const { standardItemCost } = await import("../../inventory/api/inventory");
      const cost = await standardItemCost(input.itemId);
      if (cost !== undefined && Number(cost) > 0) {
        const derived = evaluatePriceRule(rule, cost);
        trace.push({
          layer: "FORMULA",
          outcome: "WIN",
          unitPrice: derived,
          reason: `rule ${rule.id} (${rule.ruleKind === "COST_PLUS_MARGIN" ? `+${rule.marginPercent}% margin` : `+${rule.markupAmount} markup`}, rounding ${rule.rounding} ${rule.roundingPrecision}) on list ${currentList}'s scope evaluated at the moving-average cost ${cost}`,
        });
        return {
          unitPrice: derived,
          source: "PRICE_FORMULA",
          priceListId: currentList,
          agreementId: null,
          trace,
        };
      }
      trace.push({
        layer: "FORMULA",
        outcome: "SKIP",
        unitPrice: null,
        reason: `list ${currentList}'s rule ${rule.id} carries no positive on-hand cost basis (the qty-weighted moving average) — no fabricated cost`,
      });
    } else {
      trace.push({
        layer: "FORMULA",
        outcome: "SKIP",
        unitPrice: null,
        reason: `the customer's current list ${currentList} carries no active rule matching the item's scope`,
      });
    }
  } else {
    trace.push({
      layer: "FORMULA",
      outcome: "SKIP",
      unitPrice: null,
      reason: "the customer carries no current price list",
    });
  }

  // Levels 4+ (the existing BR-003 chain, verbatim — the shared derivation):
  // CUSTOMER_LIST → TIER_LIST → BASE_PRICE → MANUAL. The tail resolves
  // through resolveSalesPrice and the trace mirrors its outcome.
  const tail = await resolveSalesPrice({
    customerId: input.customerId,
    itemId: input.itemId,
    qty: input.qty,
  });
  const tailLayer: SalesPriceLayer =
    tail.source === "SALES_PRICE_LIST"
      ? "CUSTOMER_LIST"
      : tail.source === "TIER_PRICE_LIST"
        ? "TIER_LIST"
        : "BASE_PRICE";
  if (tail.source !== "MANUAL") {
    trace.push({
      layer: tailLayer,
      outcome: "WIN",
      unitPrice: tail.unitPrice,
      reason: `the existing BR-003 chain resolved ${tail.source}${
        tail.priceListId !== null ? ` (list ${tail.priceListId})` : ""
      }`,
    });
  } else {
    trace.push({
      layer: tailLayer,
      outcome: "SKIP",
      unitPrice: null,
      reason: "no list/base price resolves — the caller must supply the price explicitly",
    });
  }
  return {
    unitPrice: tail.unitPrice,
    source: tail.source,
    priceListId: tail.priceListId,
    agreementId: null,
    trace,
  };
}

export { PRICE_RE };
