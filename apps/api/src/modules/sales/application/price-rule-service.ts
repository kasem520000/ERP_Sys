import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import * as store from "../infrastructure/price-rule.store";
import type { PriceRuleRow } from "../infrastructure/price-rule.store";
import * as itemsStore from "../../items/infrastructure/items.store";
import { standardItemCost } from "../../inventory/api/inventory";
import { evaluatePriceRule } from "./pricing";
import { PriceRuleInvalidError, PriceRuleNotFoundError, PriceRuleStateError } from "../domain/sales-errors";

/**
 * Price-rule service (PHASE-060 W-181 — T-08; migration 0203 §2 — the
 * master plan's D-09 shape): the FORMULA REGISTER on the EXISTING price
 * lists — per list, ordered (position ASC, the item-over-category-over-
 * list specificity tie, the oldest row): the formula class
 * (COST_PLUS_MARGIN with the margin percent | FIXED_MARKUP with the
 * markup amount) + the rounding rule (NONE = the 6dp internal precision
 * | UP | DOWN | NEAREST at 0..6dp) + the item/category scope (the
 * conjunctive wildcards: item NULL = every item, category NULL = every
 * category, both set = both must match).
 *
 * THE LAWS: the rule NEVER writes the price-list rows (D-09 — the
 * price_lists table stays the frozen register; evaluation is at read
 * time); the evaluation order is the register's own position discipline;
 * the rules are LIVING configuration (the update rewrites with the
 * version + 1 stamp — the priced HISTORY lives in the frozen document
 * traces, never here); the no-op lifecycle flips refuse explicitly.
 *
 * THE PREVIEW (the parity law): the SAME derivation the engine freezes
 * into the quote/order line — findFirstMatchingRule → standardItemCost
 * (the qty-weighted moving average at read time) → evaluatePriceRule;
 * preview === the resolution trace's FORMULA step, byte-identical.
 */

const MARGIN_RE = /^\d+(\.\d{1,4})?$/;
const AMOUNT_RE = /^\d+(\.\d{1,4})?$/;
const ROUNDINGS = new Set(["NONE", "UP", "DOWN", "NEAREST"]);
const KINDS = new Set(["COST_PLUS_MARGIN", "FIXED_MARKUP"]);

type RuleShape = {
  priceListId: string;
  itemId: string | null;
  itemCategoryId: string | null;
  ruleKind: string;
  marginPercent: string | null;
  markupAmount: string | null;
  rounding: string;
  roundingPrecision: number;
  position: number;
  note: string | null;
  noteAr: string | null;
};

@Injectable()
export class PriceRuleService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The 0203 CHECK floors' service mirrors (the clear 422s). */
  private validateShape(input: RuleShape): void {
    if (!KINDS.has(input.ruleKind)) {
      throw new PriceRuleInvalidError(
        `rule_kind must be COST_PLUS_MARGIN or FIXED_MARKUP: ${input.ruleKind}`,
      );
    }
    if (input.ruleKind === "COST_PLUS_MARGIN" && input.marginPercent === null) {
      throw new PriceRuleInvalidError("COST_PLUS_MARGIN requires margin_percent (the 0203 CHECK floor)");
    }
    if (input.ruleKind === "FIXED_MARKUP" && input.markupAmount === null) {
      throw new PriceRuleInvalidError("FIXED_MARKUP requires markup_amount (the 0203 CHECK floor)");
    }
    if (input.marginPercent !== null && (!MARGIN_RE.test(input.marginPercent) || Number(input.marginPercent) < 0)) {
      throw new PriceRuleInvalidError(
        `margin_percent must be a non-negative decimal (≤ 4dp): ${input.marginPercent}`,
      );
    }
    if (input.markupAmount !== null && (!AMOUNT_RE.test(input.markupAmount) || Number(input.markupAmount) < 0)) {
      throw new PriceRuleInvalidError(
        `markup_amount must be a non-negative decimal (≤ 4dp): ${input.markupAmount}`,
      );
    }
    if (!ROUNDINGS.has(input.rounding)) {
      throw new PriceRuleInvalidError(`rounding must be NONE | UP | DOWN | NEAREST: ${input.rounding}`);
    }
    if (!Number.isInteger(input.roundingPrecision) || input.roundingPrecision < 0 || input.roundingPrecision > 6) {
      throw new PriceRuleInvalidError(
        `rounding_precision must be an integer 0..6 (the 0203 CHECK floor): ${input.roundingPrecision}`,
      );
    }
    if (!Number.isInteger(input.position) || input.position < 0) {
      throw new PriceRuleInvalidError(`position must be a non-negative integer: ${input.position}`);
    }
  }

  private async validateReferences(input: RuleShape): Promise<void> {
    const list = await itemsStore.findPriceListById(input.priceListId);
    if (list === undefined) {
      throw new PriceRuleInvalidError(`price list ${input.priceListId} does not exist in this tenant`);
    }
    if (input.itemId !== null) {
      const item = await itemsStore.findItemById(input.itemId);
      if (item === undefined) {
        throw new PriceRuleInvalidError(`item ${input.itemId} does not exist in this tenant`);
      }
    }
    if (input.itemCategoryId !== null) {
      const category = await itemsStore.findCategoryById(input.itemCategoryId);
      if (category === undefined) {
        throw new PriceRuleInvalidError(`item category ${input.itemCategoryId} does not exist in this tenant`);
      }
    }
  }

  async create(input: RuleShape & { actorId: string | null }): Promise<PriceRuleRow> {
    this.validateShape(input);
    await this.validateReferences(input);
    // The validated casts (the W-179 zod-validated-casts precedent):
    // validateShape narrowed the vocabulary BEFORE this call.
    const created = await store.insertRule({
      ...input,
      ruleKind: input.ruleKind as store.PriceRuleKind,
      rounding: input.rounding as store.PriceRounding,
    });
    await this.audit.record({
      action: "sales.price_rule_created",
      entityType: "price_list_rule",
      entityId: created.id,
      actorId: input.actorId ?? undefined,
      after: {
        priceListId: created.priceListId,
        itemId: created.itemId,
        itemCategoryId: created.itemCategoryId,
        ruleKind: created.ruleKind,
        marginPercent: created.marginPercent,
        markupAmount: created.markupAmount,
        rounding: created.rounding,
        roundingPrecision: created.roundingPrecision,
        position: created.position,
      },
    });
    return created;
  }

  async find(id: string): Promise<PriceRuleRow> {
    const row = await store.findRuleById(id);
    if (row === undefined) throw new PriceRuleNotFoundError(id);
    return row;
  }

  async list(filter: { priceListId?: string; activeOnly?: boolean; limit: number }): Promise<PriceRuleRow[]> {
    return store.listRules(filter);
  }

  /** The configuration rewrite (the version + 1 stamp; the full shape). */
  async update(id: string, input: RuleShape & { actorId: string | null }): Promise<PriceRuleRow> {
    const row = await this.find(id);
    this.validateShape(input);
    await this.validateReferences(input);
    // The validated casts (the W-179 zod-validated-casts precedent):
    // validateShape narrowed the vocabulary BEFORE this call.
    await store.updateRule(id, {
      itemId: input.itemId,
      itemCategoryId: input.itemCategoryId,
      ruleKind: input.ruleKind as store.PriceRuleKind,
      marginPercent: input.marginPercent,
      markupAmount: input.markupAmount,
      rounding: input.rounding as store.PriceRounding,
      roundingPrecision: input.roundingPrecision,
      position: input.position,
      note: input.note,
      noteAr: input.noteAr,
    });
    await this.audit.record({
      action: "sales.price_rule_updated",
      entityType: "price_list_rule",
      entityId: id,
      actorId: input.actorId ?? undefined,
      before: {
        ruleKind: row.ruleKind,
        marginPercent: row.marginPercent,
        markupAmount: row.markupAmount,
        rounding: row.rounding,
        roundingPrecision: row.roundingPrecision,
        position: row.position,
      },
      after: {
        ruleKind: input.ruleKind,
        marginPercent: input.marginPercent,
        markupAmount: input.markupAmount,
        rounding: input.rounding,
        roundingPrecision: input.roundingPrecision,
        position: input.position,
      },
    });
    return this.find(id);
  }

  async activate(id: string, actorId: string | null): Promise<PriceRuleRow> {
    const row = await this.find(id);
    if (row.isActive) {
      throw new PriceRuleStateError(`price rule ${id} is already active — the no-op flip refuses`);
    }
    await store.flipRuleActive(id, true);
    await this.audit.record({
      action: "sales.price_rule_activated",
      entityType: "price_list_rule",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { isActive: false },
      after: { isActive: true },
    });
    return this.find(id);
  }

  async deactivate(id: string, actorId: string | null): Promise<PriceRuleRow> {
    const row = await this.find(id);
    if (!row.isActive) {
      throw new PriceRuleStateError(`price rule ${id} is already inactive — the no-op flip refuses`);
    }
    await store.flipRuleActive(id, false);
    await this.audit.record({
      action: "sales.price_rule_deactivated",
      entityType: "price_list_rule",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { isActive: true },
      after: { isActive: false },
    });
    return this.find(id);
  }

  /**
   * THE PREVIEW (D-09's parity law: «the PREVIEW endpoint evaluates
   * identically — preview parity tested»): the SAME findFirstMatchingRule
   * → standardItemCost → evaluatePriceRule derivation the resolution
   * engine runs at its FORMULA level — the step the console renders
   * before the tenant commits the rule, byte-identical to the trace the
   * quote/order line freezes.
   */
  async preview(input: {
    priceListId: string;
    itemId: string;
  }): Promise<
    | { matched: true; ruleId: string; cost: string; unitPrice: string; rule: PriceRuleRow }
    | { matched: false; reason: string }
  > {
    const list = await itemsStore.findPriceListById(input.priceListId);
    if (list === undefined) {
      throw new PriceRuleInvalidError(`price list ${input.priceListId} does not exist in this tenant`);
    }
    const item = await itemsStore.findItemById(input.itemId);
    if (item === undefined) {
      throw new PriceRuleInvalidError(`item ${input.itemId} does not exist in this tenant`);
    }
    const rule = await store.findFirstMatchingRule(input.priceListId, input.itemId, item.categoryId);
    if (rule === undefined) {
      return { matched: false, reason: "the list carries no active rule matching the item's scope" };
    }
    const cost = await standardItemCost(input.itemId);
    if (cost === undefined || Number(cost) <= 0) {
      return {
        matched: false,
        reason: `rule ${rule.id} matched but the item carries no positive on-hand cost basis (the qty-weighted moving average) — no fabricated cost`,
      };
    }
    return { matched: true, ruleId: rule.id, cost, unitPrice: evaluatePriceRule(rule, cost), rule };
  }
}
