import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Price-rule store (PHASE-060 W-181 — T-08; migration 0203 §2, the master
 * plan's D-09 shape): the ONLY writer of the `price_list_rules` register
 * (the formula layer on the EXISTING price lists) + the evaluation hot
 * path (the (tenant, list, position) scan — W-174's OA-06 budget row).
 *
 * THE LAWS THE STORE CARRIES (the service layer validates before any
 * write reaches here — the 422 mirrors of the 0203 CHECK floors):
 * the rule NEVER writes the price-list rows (D-09: evaluation is at
 * read time — the price_lists table stays the frozen register); the
 * evaluation order is the position ASC with the SCOPE-SPECIFICITY tie
 * (the item-scoped rule beats the category-scoped beats the list-wide
 * at equal position — the W-180 partner-over-tier tie's own class),
 * then the oldest row; the conjunctive scope semantics: item_id NULL =
 * every item, item_category_id NULL = every category, BOTH set = both
 * must match.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sales access requires an ambient tenant scope");
  }
  return context.tx;
}

export type PriceRuleKind = "COST_PLUS_MARGIN" | "FIXED_MARKUP";
export type PriceRounding = "NONE" | "UP" | "DOWN" | "NEAREST";

export interface PriceRuleRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  priceListId: string;
  itemId: string | null;
  itemCategoryId: string | null;
  ruleKind: PriceRuleKind;
  marginPercent: string | null;
  markupAmount: string | null;
  rounding: PriceRounding;
  roundingPrecision: number;
  position: number;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
}

const COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", price_list_id AS "priceListId", item_id AS "itemId",
  item_category_id AS "itemCategoryId", rule_kind AS "ruleKind",
  margin_percent::text AS "marginPercent", markup_amount::text AS "markupAmount",
  rounding, rounding_precision AS "roundingPrecision", position,
  is_active AS "isActive", note, note_ar AS "noteAr"`;

export async function insertRule(input: {
  priceListId: string;
  itemId: string | null;
  itemCategoryId: string | null;
  ruleKind: PriceRuleKind;
  marginPercent: string | null;
  markupAmount: string | null;
  rounding: PriceRounding;
  roundingPrecision: number;
  position: number;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}): Promise<PriceRuleRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO price_list_rules (id, tenant_id, created_by, price_list_id, item_id,
                                  item_category_id, rule_kind, margin_percent, markup_amount,
                                  rounding, rounding_precision, position, is_active, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.priceListId},
            ${input.itemId}, ${input.itemCategoryId}, ${input.ruleKind}, ${input.marginPercent},
            ${input.markupAmount}, ${input.rounding}, ${input.roundingPrecision},
            ${input.position}, true, ${input.note}, ${input.noteAr})
  `);
  return (await findRuleById(id))!;
}

export async function findRuleById(id: string): Promise<PriceRuleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM price_list_rules WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as PriceRuleRow[])[0];
}

export async function listRules(filter: {
  priceListId?: string;
  activeOnly?: boolean;
  limit: number;
}): Promise<PriceRuleRow[]> {
  const listWhere =
    filter.priceListId === undefined
      ? sql``
      : sql`AND price_list_id = ${filter.priceListId}::uuid`;
  const activeWhere = filter.activeOnly === true ? sql`AND is_active` : sql``;
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM price_list_rules
    WHERE true ${listWhere} ${activeWhere}
    ORDER BY price_list_id, position, id LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as PriceRuleRow[];
}

/**
 * The configuration update (the register's own mutation class — the
 * rules are living configuration, never a priced append-only register:
 * the version + 1 stamp records the rewrite; the priced HISTORY lives
 * in the frozen document traces, never here).
 */
export async function updateRule(
  id: string,
  input: {
    itemId: string | null;
    itemCategoryId: string | null;
    ruleKind: PriceRuleKind;
    marginPercent: string | null;
    markupAmount: string | null;
    rounding: PriceRounding;
    roundingPrecision: number;
    position: number;
    note: string | null;
    noteAr: string | null;
  },
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE price_list_rules
    SET updated_at = now(), version = version + 1,
        item_id = ${input.itemId}, item_category_id = ${input.itemCategoryId},
        rule_kind = ${input.ruleKind}, margin_percent = ${input.marginPercent},
        markup_amount = ${input.markupAmount}, rounding = ${input.rounding},
        rounding_precision = ${input.roundingPrecision}, position = ${input.position},
        note = ${input.note}, note_ar = ${input.noteAr}
    WHERE id = ${id}
  `);
}

/** The lifecycle flag flip (is_active — the register's only state). */
export async function flipRuleActive(id: string, isActive: boolean): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE price_list_rules
    SET updated_at = now(), version = version + 1, is_active = ${isActive}
    WHERE id = ${id}
  `);
}

/**
 * THE EVALUATION HOT PATH (D-09 + D-08's level 3): the list's ACTIVE
 * rules whose scope matches the probed item — (item_id IS NULL OR
 * item_id = X) AND (item_category_id IS NULL OR category_id = C), the
 * conjunctive wildcard semantics — ordered by the evaluation order:
 * position ASC, then the scope specificity (the item-scoped first,
 * the category-scoped next, the list-wide last — the W-180
 * partner-over-tier tie's own class), then the oldest row. The engine
 * evaluates the FIRST match (one rule, one derived price — D-09's
 * "evaluation order" letter) and traces nothing else at this layer.
 */
export async function findFirstMatchingRule(
  priceListId: string,
  itemId: string,
  itemCategoryId: string | null,
): Promise<PriceRuleRow | undefined> {
  const categoryProbe =
    itemCategoryId === null
      ? sql`AND r.item_category_id IS NULL`
      : sql`AND (r.item_category_id IS NULL OR r.item_category_id = ${itemCategoryId}::uuid)`;
  const rows = await tenantTx().execute(sql`
    SELECT r.id, r.created_at::text AS "createdAt", r.updated_at::text AS "updatedAt",
      r.created_by AS "createdBy", r.price_list_id AS "priceListId", r.item_id AS "itemId",
      r.item_category_id AS "itemCategoryId", r.rule_kind AS "ruleKind",
      r.margin_percent::text AS "marginPercent", r.markup_amount::text AS "markupAmount",
      r.rounding, r.rounding_precision AS "roundingPrecision", r.position,
      r.is_active AS "isActive", r.note, r.note_ar AS "noteAr"
    FROM price_list_rules r
    WHERE r.is_active AND r.price_list_id = ${priceListId}::uuid
      AND (r.item_id IS NULL OR r.item_id = ${itemId}::uuid)
      ${categoryProbe}
    ORDER BY r.position ASC, (r.item_id IS NOT NULL) DESC,
             (r.item_category_id IS NOT NULL) DESC, r.created_at ASC, r.id
    LIMIT 1
  `);
  return (rows.rows as unknown as PriceRuleRow[])[0];
}
