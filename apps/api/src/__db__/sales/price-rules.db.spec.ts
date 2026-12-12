import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PriceRuleService } from "../../modules/sales/application/price-rule-service";
import { PriceAgreementService } from "../../modules/sales/application/price-agreement-service";
import { resolveSalesPriceTraced, evaluatePriceRule } from "../../modules/sales/application/pricing";
import { quotations, S_ACTOR, TENANT_S, setupSalesFixture, su, type SalesFixture } from "./fixtures";
import * as salesStore from "../../modules/sales/infrastructure/sales.store";
import * as partnersStore from "../../modules/partners/infrastructure/partners.store";
import * as itemsStore from "../../modules/items/infrastructure/items.store";
import {
  PriceRuleInvalidError,
  PriceRuleNotFoundError,
  PriceRuleStateError,
} from "../../modules/sales/domain/sales-errors";

/**
 * PHASE-060 (W-181 — T-08, dated 2026-12-12) ·
 * `price-rules.db.spec` — THE FORMULA GOLDEN SUITE (D-09's own letter:
 * «evaluation = the item's cost (the standard moving-average cost at
 * read time) → + margin → rounding; the PREVIEW endpoint evaluates
 * identically (preview parity tested); the rule never writes the
 * price-list rows») against the REAL embedded PostgreSQL + the REAL
 * services:
 *
 * - R1 THE REGISTER LAWS: the kind shapes (COST_PLUS requires the
 *   margin, FIXED_MARKUP the markup), the margin/markup floors, the
 *   rounding vocabulary, the precision floor 0..6, the position floor,
 *   the list/item/category A7s, the row A7.
 * - E1 THE EVALUATION: the qty-weighted cost basis (10×80 + 30×90 →
 *   3500/40 = 87.500000 — the weighting PROVEN, never a single-row
 *   read) × the margin ladder at every rounding mode (NEAREST/UP/DOWN/
 *   NONE) + the FIXED_MARKUP arm + the kind-switch floor + the no-op
 *   flip refusals.
 * - E2 THE PREVIEW PARITY (D-09's law): preview(list, item) === the
 *   resolution engine's FORMULA trace step, byte-identical.
 * - E3 THE LADDER INTERPLAY: the channel price BEATS the formula; the
 *   formula BEATS the chain; the W-180 agreement BEATS everything.
 * - E4 THE SCOPE LADDER: the conjunctive scope never matches a wrong
 *   category; the item-over-category-over-list specificity tie at equal
 *   positions; the position ordering (1 beats 2); the deactivation
 *   shifts the winner.
 * - S1 THE HONEST SKIPS: no current list; no active rule; no positive
 *   on-hand cost (never a fabricated cost) — each with the trace's own
 *   reason + the preview's matched:false shape.
 * - P1 THE PERSISTED BREADCRUMB: a REAL quotation freezes the FORMULA
 *   trace step into its line (the parity extends to the document).
 *
 * THE DETERMINISM LAW (the fixture's own «delta-based, never absolute»
 * letter): every cost-basis arm rides DEDICATED items (never the
 * shared S-A/S-B lot other suites draw from) with their own seeded
 * positions — the weighted cost is deterministic standalone AND in the
 * shared sequential run.
 */

const FORMULA_LIST = "68000681-0000-4800-8680-0000000000a1";
const CHANNEL_LIST = "68000681-0000-4800-8680-0000000000a2";
const SCOPE_LIST = "68000681-0000-4800-8680-0000000000a3";
const RULE_FREE_LIST = "68000681-0000-4800-8680-0000000000a4";
const CHANNEL_ROW = "68000681-0000-4800-8680-0000000000c1";
const CHANNEL_LIST_ROW = "68000681-0000-4800-8680-0000000000b1";
const WAREHOUSE2 = "68000681-0000-4800-8680-0000000000e1";
const STOCK_ROW_1 = "68000681-0000-4800-8680-0000000000f1";
const STOCK_ROW_2 = "68000681-0000-4800-8680-0000000000f2";
const STOCK_ROW_3 = "68000681-0000-4800-8680-0000000000f3";
const A7 = "00000000-0000-4000-8000-000000000099";

let fixture: SalesFixture;
let rules: PriceRuleService;
let agreements: PriceAgreementService;
let suClient: Client;

const audit = new AuditService(new DrizzleAuditStore());

/** The W-181 dedicated world (never the shared fixture registers). */
let costItem = ""; // the weighted-cost anchor: 10×80 + 30×90 → 87.500000
let catItem = ""; // the scope-ladder anchor: 1×100 → 100.000000
let freeItem = ""; // the no-cost anchor: no stock rows ever
let formulaCustomer = ""; // the parity/list customer (no agreements, no channels)
let ladderCustomer = ""; // the ladder customer (the channel + agreement arms)
let ruleFreeCustomer = ""; // the rule-free-list customer
let noListCustomer = ""; // the list-free customer
let rightCat = "";
let wrongCat = "";
let e1RuleId = "";
let costUomId = "";

async function createPartner(code: string, priceListId: string | null): Promise<string> {
  return withTenant(TENANT_S, async () => {
    const existing = await partnersStore.findPartnerByCode(code);
    if (existing !== undefined) return existing.id;
    const created = await partnersStore.insertPartner({
      kind: "CUSTOMER",
      code,
      name: `W181 ${code}`,
      nameAr: null,
      taxNumber: null,
      creditLimit: null,
      creditTermsId: null,
      priceListId,
    });
    return created.id;
  });
}

const SHAPE = {
  priceListId: FORMULA_LIST,
  itemId: null,
  itemCategoryId: null,
  ruleKind: "COST_PLUS_MARGIN",
  marginPercent: "25",
  markupAmount: null,
  rounding: "NEAREST",
  roundingPrecision: 2,
  position: 0,
  note: null,
  noteAr: null,
} as const;

async function createRule(input: Record<string, unknown> & { priceListId: string }): Promise<string> {
  const created = await withTenant(TENANT_S, () =>
    rules.create({ ...SHAPE, ...input, actorId: S_ACTOR } as Parameters<PriceRuleService["create"]>[0]),
  );
  return created.id;
}

beforeAll(async () => {
  fixture = await setupSalesFixture();
  rules = new PriceRuleService(audit);
  agreements = new PriceAgreementService(audit);
  suClient = await su();

  // The W-181 lists (direct master-data seeds — the W-178/W-180
  // precedent; the service/store seams stay real). The formula list
  // carries NO price_list_items rows — D-09's never-writes law means
  // the list's rows and the rules stay independent planes.
  for (const [id, name] of [
    [FORMULA_LIST, "W181 Formula List"],
    [CHANNEL_LIST, "W181 Channel List"],
    [SCOPE_LIST, "W181 Scope List"],
    [RULE_FREE_LIST, "W181 Rule-Free List"],
  ] as const) {
    await suClient.query(
      `INSERT INTO price_lists (id, tenant_id, name, kind, currency_code, status)
       VALUES ($1, $2, $3, 'SALE', 'SAR', 'ACTIVE')
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [id, TENANT_S, name],
    );
  }

  // The W-181 channel (the E3 channel-price arm): linked to its own
  // list carrying ONE costItem row at 70.
  await withTenant(TENANT_S, async () => {
    const uom = (await itemsStore.listUoms())[0]!;
    costUomId = uom.id;
    const rightCatRow = await itemsStore.insertCategory({
      code: "W181-CAT-A",
      name: "W181 Category A",
      nameAr: null,
      parentId: null,
      defaultTaxCodeId: null,
    });
    rightCat = rightCatRow.id;
    const wrongCatRow = await itemsStore.insertCategory({
      code: "W181-CAT-B",
      name: "W181 Category B",
      nameAr: null,
      parentId: null,
      defaultTaxCodeId: null,
    });
    wrongCat = wrongCatRow.id;
    const catItemRow = await itemsStore.insertItem({
      sku: "S-W181-CAT",
      name: "W181 Category item",
      nameAr: null,
      kind: "STOCK",
      uomId: uom.id,
      categoryId: rightCat,
      taxCodeId: null,
      costingMethod: "WAC",
      trackBatch: false,
      trackSerial: false,
      trackImei: false,
      hasExpiry: false,
      reorderLevel: null,
      reorderQty: null,
      basePrice: "150.000000",
    });
    catItem = catItemRow.id;
    const costItemRow = await itemsStore.insertItem({
      sku: "S-W181-COST",
      name: "W181 Cost item",
      nameAr: null,
      kind: "STOCK",
      uomId: uom.id,
      categoryId: null,
      taxCodeId: null,
      costingMethod: "WAC",
      trackBatch: false,
      trackSerial: false,
      trackImei: false,
      hasExpiry: false,
      reorderLevel: null,
      reorderQty: null,
      basePrice: "100.000000",
    });
    costItem = costItemRow.id;
    const freeItemRow = await itemsStore.insertItem({
      sku: "S-W181-FREE",
      name: "W181 Stockless item",
      nameAr: null,
      kind: "STOCK",
      uomId: uom.id,
      categoryId: null,
      taxCodeId: null,
      costingMethod: "WAC",
      trackBatch: false,
      trackSerial: false,
      trackImei: false,
      hasExpiry: false,
      reorderLevel: null,
      reorderQty: null,
      basePrice: null,
    });
    freeItem = freeItemRow.id;

    // The dedicated customers (never the shared fixture registers).
    formulaCustomer = await createPartner("S-CUST-W181F", FORMULA_LIST);
    ladderCustomer = await createPartner("S-CUST-W181L", FORMULA_LIST);
    ruleFreeCustomer = await createPartner("S-CUST-W181R", RULE_FREE_LIST);
    noListCustomer = await createPartner("S-CUST-W181N", null);
  });

  // The E3 channel row + its list's single costItem row at 70.
  await suClient.query(
    `INSERT INTO price_list_items (id, tenant_id, price_list_id, item_id, uom_id, unit_price, min_qty)
     VALUES ($1, $2, $3, $4, $5, 70.000000, 1)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [CHANNEL_LIST_ROW, TENANT_S, CHANNEL_LIST, costItem, costUomId],
  );
  await suClient.query(
    `INSERT INTO sales_channels (id, tenant_id, code, name, price_list_id, is_active)
     VALUES ($1, $2, 'W181-CH', 'W181 Channel', $3, true)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [CHANNEL_ROW, TENANT_S, CHANNEL_LIST],
  );

  // The second warehouse + THE DEDICATED COST POSITIONS (the weighting
  // proof): costItem 10×80 at S-WH + 30×90 at W181-WH2 → 3500/40 =
  // 87.500000; catItem 1×100 at S-WH → 100.000000. Direct read-model
  // seeds (the W-178 direct-master-data precedent — the read paths
  // under test; no journals involved).
  await suClient.query(
    `INSERT INTO warehouses (id, tenant_id, branch_id, code, name, is_active)
     VALUES ($1, $2, $3, 'W181-WH2', 'W181 Second warehouse', true)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [WAREHOUSE2, TENANT_S, fixture.branchId],
  );
  await suClient.query(
    `INSERT INTO item_stock (id, tenant_id, item_id, warehouse_id, qty, avg_cost)
     VALUES ($1, $2, $3, $4, 10, 80.000000), ($5, $2, $3, $6, 30, 90.000000)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [STOCK_ROW_1, TENANT_S, costItem, fixture.warehouseId, STOCK_ROW_2, WAREHOUSE2],
  );
  await suClient.query(
    `INSERT INTO item_stock (id, tenant_id, item_id, warehouse_id, qty, avg_cost)
     VALUES ($1, $2, $3, $4, 1, 100.000000)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [STOCK_ROW_3, TENANT_S, catItem, fixture.warehouseId],
  );
}, 180_000);

describe("PHASE-060 W-181 the price-rule formula plane (T-08 — D-09)", () => {
  it("R1: the register laws — the kind shapes, the floors, the vocabulary, the A7s", async () => {
    const base = { ...SHAPE, actorId: S_ACTOR } as Record<string, unknown>;
    await withTenant(TENANT_S, async () => {
      // The kind shape: COST_PLUS requires the margin; FIXED_MARKUP the markup.
      await expect(
        rules.create({ ...base, ruleKind: "COST_PLUS_MARGIN", marginPercent: null } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      await expect(
        rules.create({
          ...base,
          ruleKind: "FIXED_MARKUP",
          marginPercent: "25",
          markupAmount: null,
        } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      // The floors: the negative margin/markup; the rounding vocabulary;
      // the precision floor 0..6; the position floor.
      await expect(
        rules.create({ ...base, marginPercent: "-1" } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      await expect(
        rules.create({ ...base, ruleKind: "FIXED_MARKUP", markupAmount: "-2" } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      await expect(
        rules.create({ ...base, rounding: "SIDEWAYS" } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      await expect(
        rules.create({ ...base, roundingPrecision: 7 } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      await expect(
        rules.create({ ...base, roundingPrecision: -1 } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      await expect(
        rules.create({ ...base, position: -1 } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      // The A7s: the unknown list / item / category / row.
      await expect(
        rules.create({ ...base, priceListId: A7 } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      await expect(
        rules.create({ ...base, itemId: A7 } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      await expect(
        rules.create({ ...base, itemCategoryId: A7 } as Parameters<PriceRuleService["create"]>[0]),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
      await expect(rules.find(A7)).rejects.toBeInstanceOf(PriceRuleNotFoundError);
    });
  });

  it("E1: THE EVALUATION — the qty-weighted basis 87.500000 + every rounding mode + the lifecycle laws", async () => {
    // The create: COST_PLUS 25% NEAREST 2 → 87.5 × 1.25 = 109.375 → "109.38".
    const created = await withTenant(TENANT_S, () =>
      rules.create({ ...SHAPE, actorId: S_ACTOR }),
    );
    e1RuleId = created.id;
    expect(created.isActive).toBe(true);
    const first = await withTenant(TENANT_S, () => rules.preview({ priceListId: FORMULA_LIST, itemId: costItem }));
    expect(first).toMatchObject({ matched: true, cost: "87.500000", unitPrice: "109.38" });

    // The weighting proof: the basis is the qty-weighted average 3500/40
    // (87.500000), NEVER a single row's 80 or 90.
    expect(evaluatePriceRule({ ruleKind: "COST_PLUS_MARGIN", marginPercent: "25", markupAmount: null, rounding: "NONE", roundingPrecision: 6 }, "87.500000")).toBe("109.375000");

    // The rounding arms (the update route — the full-shape rewrite):
    const arms: readonly [string, number, string][] = [
      ["UP", 1, "109.4"],
      ["DOWN", 1, "109.3"],
      ["UP", 0, "110"],
      ["DOWN", 0, "109"],
      ["NONE", 6, "109.375000"],
    ];
    for (const [rounding, precision, expected] of arms) {
      const updated = await withTenant(TENANT_S, () =>
        rules.update(e1RuleId, {
          ...SHAPE,
          rounding,
          roundingPrecision: precision,
          actorId: S_ACTOR,
        }),
      );
      expect(updated.rounding).toBe(rounding);
      const preview = await withTenant(TENANT_S, () => rules.preview({ priceListId: FORMULA_LIST, itemId: costItem }));
      expect(preview).toMatchObject({ matched: true, unitPrice: expected });
    }

    // The kind switch: FIXED_MARKUP 2.5 NEAREST 2 → 87.5 + 2.5 = 90 → "90.00".
    await withTenant(TENANT_S, async () => {
      await rules.update(e1RuleId, {
        ...SHAPE,
        ruleKind: "FIXED_MARKUP",
        marginPercent: null,
        markupAmount: "2.5",
        rounding: "NEAREST",
        roundingPrecision: 2,
        actorId: S_ACTOR,
      });
      const markup = await rules.preview({ priceListId: FORMULA_LIST, itemId: costItem });
      expect(markup).toMatchObject({ matched: true, unitPrice: "90.00" });
      // The kind-switch floor: FIXED_MARKUP with a margin but no markup refuses.
      await expect(
        rules.update(e1RuleId, {
          ...SHAPE,
          ruleKind: "FIXED_MARKUP",
          marginPercent: "25",
          markupAmount: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(PriceRuleInvalidError);
    });

    // The no-op flip refusals (the explicit state, never an idempotent silence).
    await withTenant(TENANT_S, async () => {
      await expect(rules.activate(e1RuleId, S_ACTOR)).rejects.toBeInstanceOf(PriceRuleStateError);
      await rules.deactivate(e1RuleId, S_ACTOR);
      await expect(rules.deactivate(e1RuleId, S_ACTOR)).rejects.toBeInstanceOf(PriceRuleStateError);
      await rules.activate(e1RuleId, S_ACTOR);
    });

    // The final state E2/E3/P1 pin: COST_PLUS 25% NEAREST 2 → "109.38".
    await withTenant(TENANT_S, () =>
      rules.update(e1RuleId, { ...SHAPE, rounding: "NEAREST", roundingPrecision: 2, actorId: S_ACTOR }),
    );
    const final = await withTenant(TENANT_S, () => rules.preview({ priceListId: FORMULA_LIST, itemId: costItem }));
    expect(final).toMatchObject({ matched: true, unitPrice: "109.38" });
  });

  it("E2: THE PREVIEW PARITY (D-09's law) — the preview === the engine's FORMULA trace step", async () => {
    const preview = await withTenant(TENANT_S, () => rules.preview({ priceListId: FORMULA_LIST, itemId: costItem }));
    expect(preview).toMatchObject({ matched: true, unitPrice: "109.38", cost: "87.500000" });
    const resolved = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: formulaCustomer, itemId: costItem, qty: "1", date: "2026-06-15" }),
    );
    // The engine's ladder: AGREEMENT SKIP → CHANNEL_PRICE SKIP → FORMULA WIN.
    expect(resolved.source).toBe("PRICE_FORMULA");
    expect(resolved.unitPrice).toBe("109.38");
    expect(resolved.priceListId).toBe(FORMULA_LIST);
    expect(resolved.trace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "SKIP" });
    expect(resolved.trace[1]).toMatchObject({ layer: "CHANNEL_PRICE", outcome: "SKIP" });
    expect(resolved.trace[2]).toMatchObject({ layer: "FORMULA", outcome: "WIN", unitPrice: "109.38" });
    // THE PARITY: byte-identical unit prices + the same rule + the same
    // reason the document trace freezes.
    if (preview.matched) {
      expect(preview.unitPrice).toBe(resolved.trace[2]!.unitPrice);
      expect(preview.ruleId).toBe(e1RuleId);
      expect(resolved.trace[2]!.reason).toContain(e1RuleId);
    } else {
      throw new Error("the parity arm expects both sides matched");
    }
  });

  it("E3: THE LADDER INTERPLAY — channel price > formula > the chain; the W-180 agreement > all", async () => {
    // (a) No channel → the FORMULA wins over the chain (the base price 100
    // loses; the formula's own list carries no rows — the only list-plane
    // candidate IS the formula).
    const viaFormula = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: ladderCustomer, itemId: costItem, qty: "1", date: "2026-06-15" }),
    );
    expect(viaFormula.source).toBe("PRICE_FORMULA");
    expect(viaFormula.unitPrice).toBe("109.38");
    // (b) With the channel → the CHANNEL PRICE (70) beats the formula.
    const viaChannel = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({
        customerId: ladderCustomer,
        itemId: costItem,
        qty: "1",
        date: "2026-06-15",
        salesChannelId: CHANNEL_ROW,
      }),
    );
    expect(viaChannel.source).toBe("SALES_PRICE_LIST");
    expect(viaChannel.unitPrice).toBe("70.000000");
    expect(viaChannel.trace[1]).toMatchObject({ layer: "CHANNEL_PRICE", outcome: "WIN" });
    // (c) With the W-180 agreement (95) → the AGREEMENT beats every layer.
    const created = await withTenant(TENANT_S, () =>
      agreements.create({
        agreementNo: "PA-W181-LADDER",
        partnerId: ladderCustomer,
        customerTierId: null,
        itemId: costItem,
        salesChannelId: null,
        unitPrice: "95.000000",
        currencyCode: "SAR",
        validFrom: "2026-01-01",
        validTo: null,
        minQty: "1",
        maxQty: null,
        priority: 100,
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    await withTenant(TENANT_S, () => agreements.activate(created.id, S_ACTOR));
    const viaAgreement = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({
        customerId: ladderCustomer,
        itemId: costItem,
        qty: "1",
        date: "2026-06-15",
        salesChannelId: CHANNEL_ROW,
      }),
    );
    expect(viaAgreement.source).toBe("PRICE_AGREEMENT");
    expect(viaAgreement.unitPrice).toBe("95.0000"); // the register's 19,4 scale
    expect(viaAgreement.trace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "WIN" });
  });

  it("E4: THE SCOPE LADDER — the conjunctive scope, the specificity tie, the position order, the deactivation shift", async () => {
    // The rules on the SCOPE list: C (conjunctive item×WRONG-category,
    // position 0), I (item-scoped, 1), G (category-scoped, 1), W
    // (list-wide, 1), P (list-wide, 2 — the position-order proof).
    await createRule({
      priceListId: SCOPE_LIST,
      itemId: catItem,
      itemCategoryId: wrongCat,
      marginPercent: "5",
      position: 0,
    });
    const itemScopedId = await createRule({
      priceListId: SCOPE_LIST,
      itemId: catItem,
      marginPercent: "10",
      position: 1,
    });
    await createRule({
      priceListId: SCOPE_LIST,
      itemCategoryId: rightCat,
      marginPercent: "20",
      position: 1,
    });
    await createRule({
      priceListId: SCOPE_LIST,
      marginPercent: "30",
      position: 1,
    });
    await createRule({
      priceListId: SCOPE_LIST,
      marginPercent: "40",
      position: 2,
    });

    // (a) catItem: the conjunctive (item matches, category MISMATCHES)
    // never fires; the item-scoped I beats the category G and the
    // list-wide W at the SAME position — 100 × 1.10 = "110.00".
    const viaItem = await withTenant(TENANT_S, () => rules.preview({ priceListId: SCOPE_LIST, itemId: catItem }));
    expect(viaItem).toMatchObject({ matched: true, unitPrice: "110.00" });
    if (!viaItem.matched) throw new Error("unreachable");
    expect(viaItem.ruleId).toBe(itemScopedId);

    // (b) The deactivation shifts the winner to the category-scoped G:
    // 100 × 1.20 = "120.00".
    await withTenant(TENANT_S, () => rules.deactivate(itemScopedId, S_ACTOR));
    const viaCategory = await withTenant(TENANT_S, () => rules.preview({ priceListId: SCOPE_LIST, itemId: catItem }));
    expect(viaCategory).toMatchObject({ matched: true, unitPrice: "120.00" });
    if (!viaCategory.matched) throw new Error("unreachable");
    expect(viaCategory.rule.marginPercent).toBe("20.0000");

    // (c) costItem (categoryless): only the list-wide rules match —
    // the position 1 rule W (30%) beats the position 2 rule P (40%):
    // 87.5 × 1.30 = 113.75 → "113.75".
    const viaListWide = await withTenant(TENANT_S, () => rules.preview({ priceListId: SCOPE_LIST, itemId: costItem }));
    expect(viaListWide).toMatchObject({ matched: true, unitPrice: "113.75" });
  });

  it("S1: THE HONEST SKIPS — no list, no rule, no cost basis (never a fabricated cost)", async () => {
    // (a) The list-free customer: the trace carries the FORMULA SKIP.
    const noList = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: noListCustomer, itemId: costItem, qty: "1", date: "2026-06-15" }),
    );
    expect(noList.trace[2]).toMatchObject({ layer: "FORMULA", outcome: "SKIP" });
    expect(noList.trace[2]!.reason).toContain("no current price list");
    expect(noList.trace[3]).toMatchObject({ layer: "BASE_PRICE", outcome: "WIN" });
    expect(noList.unitPrice).toBe("100.000000"); // costItem's base price
    // (b) The rule-free list: the preview's matched:false + the trace's SKIP.
    const noRulePreview = await withTenant(TENANT_S, () =>
      rules.preview({ priceListId: RULE_FREE_LIST, itemId: costItem }),
    );
    expect(noRulePreview).toMatchObject({ matched: false });
    if (noRulePreview.matched === false) {
      expect(noRulePreview.reason).toContain("no active rule");
    }
    const noRule = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: ruleFreeCustomer, itemId: costItem, qty: "1", date: "2026-06-15" }),
    );
    expect(noRule.trace[2]).toMatchObject({ layer: "FORMULA", outcome: "SKIP" });
    expect(noRule.trace[2]!.reason).toContain("no active rule");
    // (c) The stockless item (the list-wide E1 rule matches, the cost
    // doesn't exist): the honest SKIP — never a fabricated 0-cost price.
    const noCostPreview = await withTenant(TENANT_S, () =>
      rules.preview({ priceListId: FORMULA_LIST, itemId: freeItem }),
    );
    expect(noCostPreview).toMatchObject({ matched: false });
    if (noCostPreview.matched === false) {
      expect(noCostPreview.reason).toContain("no positive on-hand cost basis");
    }
    const noCost = await withTenant(TENANT_S, () =>
      resolveSalesPriceTraced({ customerId: formulaCustomer, itemId: freeItem, qty: "1", date: "2026-06-15" }),
    );
    expect(noCost.trace[2]).toMatchObject({ layer: "FORMULA", outcome: "SKIP" });
    expect(noCost.trace[2]!.reason).toContain("no positive on-hand cost basis");
    // freeItem's base is null → the chain's honest MANUAL.
    expect(noCost.source).toBe("MANUAL");
  });

  it("P1: THE PERSISTED BREADCRUMB — a REAL quotation freezes the FORMULA step into its line", async () => {
    const quote = await withTenant(TENANT_S, () =>
      quotations.create({
        branchId: fixture.branchId,
        customerId: formulaCustomer,
        salesRepId: null,
        quoteDate: "2026-06-15",
        validUntil: "2026-07-15",
        currencyCode: "SAR",
        exchangeRate: null,
        note: "W181 formula probe",
        noteAr: null,
        actorId: S_ACTOR,
        lines: [
          {
            itemId: costItem,
            description: "formula line",
            descriptionAr: null,
            qty: "2",
            unitPrice: null,
            discountAmount: null,
            taxCodeId: fixture.taxCodeIds.notSubject,
            note: null,
          },
        ],
      }),
    );
    const lines = await withTenant(TENANT_S, () => salesStore.listQuotationLines(quote.id));
    expect(lines).toHaveLength(1);
    // The document's own 19,6 scale carries the derived price.
    expect(lines[0]!.unitPrice).toBe("109.380000");
    const trace = lines[0]!.priceTrace as { layer: string; outcome: string; unitPrice: string | null }[];
    expect(Array.isArray(trace)).toBe(true);
    expect(trace[0]).toMatchObject({ layer: "AGREEMENT", outcome: "SKIP" });
    expect(trace[1]).toMatchObject({ layer: "CHANNEL_PRICE", outcome: "SKIP" });
    expect(trace[2]).toMatchObject({ layer: "FORMULA", outcome: "WIN", unitPrice: "109.38" });
  });
});
