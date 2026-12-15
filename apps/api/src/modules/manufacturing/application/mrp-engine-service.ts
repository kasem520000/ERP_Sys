import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { requireActiveWarehouse } from "../../inventory/application/movement-core";
import { tenantActiveEntitlements } from "../../tenancy/infrastructure/tenancy.store";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { liftDirectTerms } from "../../localization/application/season-demand";
import { SEASONS_FEATURE_FLAG } from "../../localization/domain/season-packs";
import * as seasonStore from "../../localization/infrastructure/season-packs.store";
import * as store from "../infrastructure/planning.store";
import {
  computeLowLevelCodes,
  explodeDemand,
  resolveSubstitutions,
  type BomGraph,
  type BomGraphNode,
  type BomSubstitute,
  type SubstitutionSplit,
} from "../domain/mrp/explosion";
import {
  autoSafetyStock,
  bucketIndexCovering,
  buildBuckets,
  planItemBuckets,
  type DemandTerm,
  type LotSizingInput,
  type SupplyTerm,
} from "../domain/mrp/netting";
import { MrpRunInputInvalidError, MrpRunNotFoundError } from "../domain/manufacturing-errors";

/**
 * MRP engine service (PHASE-043 T-04; H-03/M-01/M-07…M-11): the
 * deterministic, explanation-first net-requirements run. One run =
 * one (warehouse, parameters) snapshot: the FULL parameter set is stored
 * on the run row (replayable determinism — same data + same params ⇒ the
 * same plan), the demand/supply lines ARE the input evidence, and every
 * suggestion carries its per-bucket netting drill-down (the jsonb column
 * is this service's `netting` payload).
 *
 * THE NETTING (INV-030 — the pure kernel in domain/mrp/netting.ts):
 *   net = (MPS + unreserved firm sales + safety gap)
 *        − (qualified on-hand − reserved)
 *        − (open POs + open MOs + inbound transfers)
 *   + in-flight converted suggestions (SUGGESTED_RECEIPT — re-runs never
 *     re-suggest an accepted-but-not-yet-open order: the no-double-order
 *     law) + co/by-product receipts from open MOs and this run's own
 *     planned orders (M-11 netting).
 *
 * The leveling: items process by ascending LOW-LEVEL CODE over the BOM
 * graph UNION the substitution edges (primary → substitute — a
 * substitute's planning demand originates at the primary's netting, so it
 * always nets after it) UNION the CO-PRODUCT OUTPUT edges (producer →
 * its BOM's outputs — the round-2 item-4 fix: a co-product's planning
 * always nets after every producer feeding it, so THIS RUN's own
 * production suggestions count as its inbound BEFORE its coverage
 * suggestion is issued, deterministically in both item-id orders).
 * Phantom flattening (M-08) and substitution
 * resolution (M-09) live in the pure kernel; this service orchestrates
 * the reads, the per-item re-plan when substitution shifts demand, and
 * the snapshot writes.
 *
 * Determinism notes (the module README's law): REGENERATIVE derives the
 * scope (every STOCK item with ANY planning signal at the warehouse);
 * NET_CHANGE requires the explicit item list — both compute the SAME
 * plan for their scope (the honest net-change contract: the scope is the
 * difference, not the algorithm), and BOTH expand the scope to the
 * PLANNING CLOSURE (the 043-audit item-2 fix: the transitive BOM
 * components + every substitute + the co-product outputs — a run never
 * drops the demand its own explosion pushes onto a signal-less
 * component). Execution is synchronous within the
 * caller's UoW (the run row carries its own lifecycle for the audit
 * trail); the depth cap + the memoized kernel bound the walk.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(date: string, days: number): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

export interface RunMrpInput {
  warehouseId: string;
  bucketSize: "DAY" | "WEEK";
  horizonBuckets: number;
  runMode: "REGENERATIVE" | "NET_CHANGE";
  /** NET_CHANGE: required (1..200 items). REGENERATIVE: ignored (derived). */
  scopeItemIds?: readonly string[];
  /** When true, shortfalls prefer an inter-warehouse TRANSFER suggestion
   * (from the largest static surplus) over producing/buying. Default
   * false — the conservative ordering-first default. */
  allowTransfers?: boolean;
  asOfDate?: string | null;
  actorId: string | null;
}

export interface RunMrpResult {
  run: store.MrpRunRow;
  suggestions: store.MrpSuggestionRow[];
}

/** The effective safety-stock qty for one item (MANUAL value or the AUTO
 * computation over the look-back demand — M-01's deterministic z×σ×√LT). */
async function effectiveSafetyStock(
  item: store.ItemPlanningRow,
  warehouseId: string,
  asOf: string,
): Promise<string> {
  if (item.safetyStockPolicy === "AUTO") {
    const daily = await store.listDailySalesDemands(
      item.id,
      warehouseId,
      item.ssLookbackDays ?? 90,
      asOf,
    );
    return autoSafetyStock({
      serviceLevelPct: item.ssServiceLevelPct ?? "95",
      dailyDemands: daily,
      leadTimeDays: item.leadTimeDays ?? 0,
    });
  }
  return item.safetyStockQty ?? "0";
}

@Injectable()
export class MrpEngineService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -- reads -------------------------------------------------------------------------

  async findRun(id: string): Promise<store.MrpRunRow> {
    const run = await store.findMrpRunById(id);
    if (run === undefined) throw new MrpRunNotFoundError(id);
    return run;
  }

  async listRuns(filter: { warehouseId?: string; limit: number }): Promise<store.MrpRunRow[]> {
    return store.listMrpRuns(filter);
  }

  async getRunDetail(id: string): Promise<{
    run: store.MrpRunRow;
    demandLines: store.MrpDemandLineRow[];
    supplyLines: store.MrpSupplyLineRow[];
    suggestions: store.MrpSuggestionRow[];
  }> {
    const run = await this.findRun(id);
    return {
      run,
      demandLines: await store.listMrpDemandLines({ runId: id }),
      supplyLines: await store.listMrpSupplyLines({ runId: id }),
      suggestions: await store.listMrpSuggestions({ runId: id, limit: 500 }),
    };
  }

  // -- the run -----------------------------------------------------------------------

  async run(input: RunMrpInput): Promise<RunMrpResult> {
    // 1. Validate the parameters (fail-closed BEFORE any row is written).
    await requireActiveWarehouse(input.warehouseId);
    if (input.horizonBuckets < 1 || input.horizonBuckets > 366) {
      throw new MrpRunInputInvalidError(`horizonBuckets must be 1..366 — got ${input.horizonBuckets}`);
    }
    const asOf = input.asOfDate ?? today();
    if (!DATE_RE.test(asOf) || Number.isNaN(Date.parse(`${asOf}T00:00:00Z`))) {
      throw new MrpRunInputInvalidError(`asOfDate must be an ISO date (YYYY-MM-DD): ${asOf}`);
    }
    let scopeItemIds: string[];
    let requestedItemIds: string[] | null = null;
    if (input.runMode === "NET_CHANGE") {
      if (input.scopeItemIds === undefined || input.scopeItemIds.length < 1 || input.scopeItemIds.length > 200) {
        throw new MrpRunInputInvalidError(
          "NET_CHANGE runs require an explicit scope of 1..200 item ids (the honest net-change contract: the scope is the difference, not the algorithm)",
        );
      }
      requestedItemIds = [...new Set(input.scopeItemIds)];
      // The PLANNING CLOSURE (the 043-audit item-2 fix): the run must plan
      // every item its scope can push demand onto — the operator's request
      // stays ≤ 200, but the plan expands to the transitive components +
      // substitutes + co-product outputs. Pre-fix, an explosion's demand on
      // a signal-less component outside the scope was pushed and never
      // consumed — the silent drop the audit reproduced in BOTH modes
      // (deriveScopeItems requires an independent signal, so REGENERATIVE
      // missed signal-less components too). Multi-level planning (M-07/
      // M-08/M-09/M-11) requires the transitive plan; the operator never
      // enumerates components by hand.
      scopeItemIds = await this.scopeClosure(requestedItemIds);
    } else {
      const derived = await store.deriveScopeItems(input.warehouseId);
      scopeItemIds = await this.scopeClosure(derived);
    }
    const params = {
      warehouseId: input.warehouseId,
      bucketSize: input.bucketSize,
      horizonBuckets: input.horizonBuckets,
      runMode: input.runMode,
      scopeItemIds,
      requestedItemIds,
      allowTransfers: input.allowTransfers === true,
      asOfDate: asOf,
    };

    // 2. The run row (RUNNING — the honest lifecycle marker; the same UoW
    //    flips it COMPLETED/FAILED at the end, so a crash rolls the whole
    //    run back — no half-written plans, ever).
    const run = await store.insertMrpRun({
      runMode: input.runMode,
      bucketSize: input.bucketSize,
      horizonBuckets: input.horizonBuckets,
      warehouseId: input.warehouseId,
      asOfDate: asOf,
      scopeItemIds,
      params,
      actorId: input.actorId,
    });

    try {
      const suggestions = await this.executeRun(run, params, input.actorId);
      await store.patchMrpRun({
        id: run.id,
        status: "COMPLETED",
        stats: {
          items: scopeItemIds.length,
          suggestions: suggestions.length,
          byType: suggestions.reduce<Record<string, number>>((acc, s) => {
            acc[s.suggestionType] = (acc[s.suggestionType] ?? 0) + 1;
            return acc;
          }, {}),
        },
      });
      await this.audit.record({
        action: "manufacturing.mrp.run_completed",
        entityType: "mrp_run",
        entityId: run.id,
        actorId: input.actorId ?? undefined,
        after: { ...params, suggestions: suggestions.length },
      });
      return { run: (await store.findMrpRunById(run.id))!, suggestions };
    } catch (error) {
      // The typed failure record: the run row survives with its error code
      // ONLY when the UoW itself is not rolled back (a constraint violation
      // rolls everything — the honest fail-closed).
      const code = error instanceof Error ? error.name : "MRP_RUN_FAILED";
      await store.patchMrpRun({ id: run.id, status: "FAILED", errorCode: code });
      throw error;
    }
  }

  /**
   * The planning closure (the 043-audit item-2 fix): scope ∪ the transitive
   * BOM components ∪ every substitute of every substitutable line in the
   * reachable subgraph ∪ the co-product outputs of the reachable BOMs —
   * and the outputs are TRAVERSED like any member (the round-3 scope
   * expansion). Co-product outputs are FULL planning members, not
   * supply-only rows: a co-product with its own BOM and independent
   * demand is a PRODUCER in its own right — its make order demands ITS
   * components, so its recipe's members (components, substitutes, its
   * own co-outputs) join the closure too (pre-fix the "supply-only: no
   * traversal" rule silently dropped them: the operator scoped the
   * producer alone, the co-product's own suggestion existed, but its
   * components' explosion demand landed on items the walk never visited
   * — the demand vanished, exactly the item-2 silent-drop family through
   * the output edge). Substitutes traverse further (a manufactured
   * substitute's own components are demanded when it is planned). The
   * leveling's OUTPUT edge (round-2 item-4) still guarantees every
   * producer nets before the co-products it feeds — traversal order in
   * the closure never affects the plan. Reads the same graph the walk
   * will read — one UoW, one consistent view.
   */
  private async scopeClosure(scopeItemIds: readonly string[]): Promise<string[]> {
    const graphRows = await store.loadActiveBomGraph();
    const byItem = new Map(graphRows.map((node) => [node.itemId, node]));
    const lineIds = graphRows.flatMap((node) => node.lines.map((line) => line.lineId));
    const substitutionRows = await store.loadSubstitutionsForLines(lineIds);
    const outputsCache = new Map<string, Awaited<ReturnType<typeof store.listBomOutputs>>>();
    const closure = new Set<string>(scopeItemIds);
    const queue = [...scopeItemIds];
    while (queue.length > 0) {
      const node = byItem.get(queue.shift()!);
      if (node === undefined) continue;
      for (const line of node.lines) {
        if (!closure.has(line.componentItemId)) {
          closure.add(line.componentItemId);
          queue.push(line.componentItemId);
        }
        for (const sub of substitutionRows.get(line.lineId) ?? []) {
          if (!closure.has(sub.substituteItemId)) {
            closure.add(sub.substituteItemId);
            queue.push(sub.substituteItemId);
          }
        }
      }
      let outputs = outputsCache.get(node.bomId);
      if (outputs === undefined) {
        outputs = await store.listBomOutputs(node.bomId);
        outputsCache.set(node.bomId, outputs);
      }
      for (const output of outputs) {
        // A full planning member (the round-3 scope expansion): traverse
        // it — its own recipe's members join the plan (the Set guard
        // keeps the traversal finite; a degenerate mutual-production
        // pair still fails closed in the LEVELING with the typed
        // BomGraphCycleError, never here).
        if (!closure.has(output.itemId)) {
          closure.add(output.itemId);
          queue.push(output.itemId);
        }
      }
    }
    return [...closure];
  }

  /** The engine body — reads, levels, nets, writes. */
  private async executeRun(
    run: store.MrpRunRow,
    params: {
      warehouseId: string;
      bucketSize: "DAY" | "WEEK";
      horizonBuckets: number;
      runMode: string;
      scopeItemIds: string[];
      allowTransfers: boolean;
      asOfDate: string;
    },
    actorId: string | null,
  ): Promise<store.MrpSuggestionRow[]> {
    const { warehouseId, bucketSize, asOfDate } = params;
    const bucketStarts = buildBuckets(asOfDate, bucketSize, params.horizonBuckets);
    const bucketOf = (date: string | null): number =>
      date === null ? 0 : bucketIndexCovering(date, bucketStarts, bucketSize);
    // THE HORIZON BOUNDARY (the 043-audit item-7 fix): a signal dated
    // beyond the last bucket's span used to CLAMP into the last bucket —
    // a PO arriving after the horizon suppressed an in-horizon net
    // requirement (the buyer never ordered — a stockout), and an
    // MPS/sales demand beyond the horizon generated in-horizon demand
    // (misleading, too early). Beyond-horizon signals are now OUTSIDE
    // the plan (the horizon is the boundary; the source documents stay
    // visible). Undated SUPPLY legs never count (the no-date-no-promise
    // law — conservative netting never under-orders); undated DEMAND
    // stays in the past-due fold (bucket 0 — conservative the other way).
    const horizonLimit = addDaysIso(
      bucketStarts[bucketStarts.length - 1]!,
      bucketSize === "DAY" ? 1 : 7,
    );
    const beyondHorizon = (date: string | null): boolean =>
      date !== null && date >= horizonLimit;

    // -- the reads (one pass; the snapshots ride these exact rows) -----
    const planningItems = new Map<string, store.ItemPlanningRow>();
    for (const itemId of params.scopeItemIds) {
      const item = await store.findItemPlanning(itemId);
      if (item !== undefined) planningItems.set(itemId, item);
    }
    const graphRows = await store.loadActiveBomGraph();
    const graphNodes = new Map<string, BomGraphNode>();
    const graph: BomGraph = { nodes: graphNodes };
    for (const node of graphRows) graphNodes.set(node.itemId, node);
    const lineIds = graphRows.flatMap((node) => node.lines.map((line) => line.lineId));
    const substitutionRows = await store.loadSubstitutionsForLines(lineIds);
    /** parentItem → (component line id → ordered substitutes). */
    const substitutionsByLine = new Map<string, readonly BomSubstitute[]>(
      [...substitutionRows.entries()].map(([lineId, list]) => [
        lineId,
        list.map((row) => ({ substituteItemId: row.substituteItemId, priority: row.priority })),
      ]),
    );
    const mpsEntries = await store.listMpsEntries({
      warehouseId,
      from: bucketStarts[0]!,
      limit: 5000,
    });
    const firmSales = await store.listFirmSalesDemand(warehouseId);
    const qualifiedOnHand = await store.listQualifiedOnHand(warehouseId);
    const reservations = await store.listActiveReservations(warehouseId);
    const openPos = await store.listOpenPoSupply(warehouseId);
    const openMos = await store.listOpenMoSupply(warehouseId);
    const inbound = await store.listInboundTransfers(warehouseId);
    const coProducts = await store.listCoProductSupply(warehouseId);
    const inFlight = await store.listInFlightConvertedSuggestions(warehouseId);

    // -- the leveling (low-level codes over BOM ∪ substitution edges) --
    // The leveling graph: the BOM edges (parent → component) UNION the
    // substitution edges hanging off the PRIMARY COMPONENT (primary →
    // substitute — NOT off the parent: the substitute's planning demand
    // originates at the primary's netting, so its low-level code must
    // exceed the primary's, which a sibling edge cannot guarantee).
    // SCOPED TO THE RUN'S CLOSURE (the 043-audit item-2 hardening): a
    // cycle ANYWHERE in the tenant's accumulated BOM graph (a cross-BOM
    // A→B plus B→A pair — data debt the BOM activation check cannot see)
    // used to kill EVERY run on the tenant (the LLC walk is whole-graph).
    // The edges now come only from the closure's own members — a distant
    // cycle no longer blocks planning of unrelated items, while a cycle
    // INSIDE the planned subgraph still fails with the typed
    // BomGraphCycleError (the fail-closed law, acceptance criterion 2).
    const scopeSet = new Set(params.scopeItemIds);
    const llcEdges = new Map<string, { lines: { componentItemId: string }[] }>();
    for (const node of graphRows) {
      if (!scopeSet.has(node.itemId)) continue;
      llcEdges.set(node.itemId, {
        lines: node.lines.map((line) => ({ componentItemId: line.componentItemId })),
      });
    }
    for (const node of graphRows) {
      if (!scopeSet.has(node.itemId)) continue;
      for (const line of node.lines) {
        for (const sub of substitutionRows.get(line.lineId) ?? []) {
          const primary = llcEdges.get(line.componentItemId);
          if (primary !== undefined) {
            primary.lines.push({ componentItemId: sub.substituteItemId });
          } else {
            llcEdges.set(line.componentItemId, { lines: [{ componentItemId: sub.substituteItemId }] });
          }
        }
      }
    }
    // THE CO-PRODUCT LEVELING EDGE (the 043-audit round-2 item-4 fix):
    // producer → its BOM's co/by-product outputs. The walk must net a
    // co-product's planning AFTER every producer whose make orders feed
    // it — the inbound from THIS RUN's own production suggestions
    // (pushed at the producing order's due bucket) counts BEFORE the
    // co-product's coverage suggestion is issued. Pre-fix the edge did
    // not exist: a co-product without its own BOM sits at LLC 0 — level
    // with a parentless producer, and the string tie-break on the item
    // id decided the walk order, so the PLAN CHANGED with the items'
    // id creation order (an id-first co-product planned before its
    // producer: its independent demand generated a full coverage
    // suggestion — a purchase/make order for goods the producer's
    // suggestion was about to output — double-planning; a producer-first
    // id order accidentally planned it right). A co-product WITH its own
    // BOM sits at the same LLC as a single-level producer — the same
    // tie-break, the same position dependence. The output edge makes
    // the order deterministic in BOTH id orders. (A degenerate
    // mutual-production pair — A's BOM outputs B while B's BOM consumes
    // A — now cycles in the leveling and fails closed with the typed
    // BomGraphCycleError, the honest treatment of degenerate data.)
    for (const node of graphRows) {
      if (!scopeSet.has(node.itemId)) continue;
      const outputs = await store.listBomOutputs(node.bomId);
      for (const output of outputs) {
        const parentEdges = llcEdges.get(node.itemId);
        if (parentEdges !== undefined) {
          parentEdges.lines.push({ componentItemId: output.itemId });
        } else {
          llcEdges.set(node.itemId, { lines: [{ componentItemId: output.itemId }] });
        }
      }
    }
    const llc = computeLowLevelCodes({ nodes: llcEdges });
    // Scope items absent from the graph carry llc 0 (leaves).
    const orderedItems = [...planningItems.keys()].sort((a, b) => {
      const la = llc.get(a) ?? 0;
      const lb = llc.get(b) ?? 0;
      return la !== lb ? la - lb : a < b ? -1 : 1;
    });

    // -- the per-item terms (direct demand + static supply) ------------
    const demandByItem = new Map<string, DemandTerm[]>();
    const supplyByItem = new Map<string, SupplyTerm[]>();
    const pushDemand = (itemId: string, term: DemandTerm): void => {
      const list = demandByItem.get(itemId) ?? [];
      list.push(term);
      demandByItem.set(itemId, list);
    };
    const pushSupply = (itemId: string, term: SupplyTerm): void => {
      const list = supplyByItem.get(itemId) ?? [];
      list.push(term);
      supplyByItem.set(itemId, list);
    };

    for (const entry of mpsEntries) {
      if (!planningItems.has(entry.itemId)) continue;
      if (beyondHorizon(entry.bucketStart)) continue;
      pushDemand(entry.itemId, {
        itemId: entry.itemId,
        bucketIndex: bucketOf(entry.bucketStart),
        kind: "MPS",
        qty: entry.qty,
        mpsEntryId: entry.id,
      });
    }
    for (const line of firmSales) {
      if (!planningItems.has(line.itemId)) continue;
      if (beyondHorizon(line.demandDate)) continue;
      pushDemand(line.itemId, {
        itemId: line.itemId,
        bucketIndex: bucketOf(line.demandDate),
        kind: "SALES_ORDER",
        qty: line.qty,
        salesOrderLineId: line.salesOrderLineId,
      });
    }
    // PHASE-063 (W-236 — T-06, D-05): THE SEASONAL DEMAND HOOK — the
    // 043 engine's own demand assembly widened with the season packs'
    // per-item uplift profiles. THE LAW: 063 never re-implements
    // reorder math — the localization module's PURE lift helper
    // (liftDirectTerms) multiplies the DIRECT demand already assembled
    // above (MPS + unreserved firm sales) IN PLACE by the active
    // season's multiplier (1 + upliftPct/100) × (demandFactor ?? 1) —
    // a profiled item's suggestion is LIFTED exactly by its active
    // season's multiplier (the acceptance's own law: a Ramadan
    // profile lifts a seeded item's reorder suggestion), and the
    // lifted term keeps its OWN kind + lineage (the committed 0076
    // demand_kind catalog admits no parallel kind — the lift is a
    // multiplier on the direct terms, never a second demand row).
    // The store read is the gated one (ACTIVE packs whose Gregorian
    // window covers the run's as-of date; ONE deterministic profile
    // per item — two overlapping seasons never compound); the flag
    // gate (localization.seasons — W-230's closed catalog, CONSUMED)
    // and a failed read are FAIL-CLOSED INERT: no lift, the run
    // itself NEVER breaks (the tafqeet-on-screen precedent).
    await this.applySeasonalLift(asOfDate, demandByItem);
    for (const row of qualifiedOnHand) {
      if (!planningItems.has(row.itemId)) continue;
      pushSupply(row.itemId, {
        itemId: row.itemId,
        bucketIndex: 0,
        kind: "ON_HAND",
        qty: row.qty,
        batchId: row.batchId,
        expiresOn: row.expiresOn,
      });
    }
    for (const row of reservations) {
      if (!planningItems.has(row.itemId)) continue;
      pushSupply(row.itemId, { itemId: row.itemId, bucketIndex: 0, kind: "RESERVED", qty: row.qty });
    }
    for (const row of openPos) {
      if (!planningItems.has(row.itemId)) continue;
      // No date or beyond the horizon: never in-horizon supply.
      if (row.expectedDate === null || beyondHorizon(row.expectedDate)) continue;
      pushSupply(row.itemId, {
        itemId: row.itemId,
        bucketIndex: bucketOf(row.expectedDate),
        kind: "OPEN_PO",
        qty: row.remainingQty,
        purchaseOrderId: row.purchaseOrderId,
      });
    }
    for (const row of openMos) {
      if (!planningItems.has(row.itemId)) continue;
      if (row.plannedDate === null || beyondHorizon(row.plannedDate)) continue;
      pushSupply(row.itemId, {
        itemId: row.itemId,
        bucketIndex: bucketOf(row.plannedDate),
        kind: "OPEN_MO",
        qty: row.remainingQty,
        productionOrderId: row.productionOrderId,
      });
    }
    for (const row of inbound) {
      if (!planningItems.has(row.itemId)) continue;
      pushSupply(row.itemId, {
        itemId: row.itemId,
        bucketIndex: 0,
        kind: "INBOUND_TRANSFER",
        qty: row.qty,
        stockTransferId: row.stockTransferId,
      });
    }
    for (const row of coProducts) {
      if (!planningItems.has(row.itemId)) continue;
      if (beyondHorizon(row.plannedDate)) continue;
      pushSupply(row.itemId, {
        itemId: row.itemId,
        bucketIndex: bucketOf(row.plannedDate),
        kind: "CO_PRODUCT",
        qty: row.qty,
        productionOrderId: row.productionOrderId,
      });
    }
    for (const row of inFlight) {
      if (!planningItems.has(row.itemId)) continue;
      if (beyondHorizon(row.dueDate)) continue;
      pushSupply(row.itemId, {
        itemId: row.itemId,
        bucketIndex: bucketOf(row.dueDate),
        kind: "SUGGESTED_RECEIPT",
        qty: row.qty,
      });
    }

    // -- the sequential leveled walk ------------------------------------
    const demandLineInserts: store.MrpDemandLineInsert[] = [];
    const supplyLineInserts: store.MrpSupplyLineInsert[] = [];
    const suggestionInserts: store.MrpSuggestionInsert[] = [];

    for (const itemId of orderedItems) {
      const item = planningItems.get(itemId)!;
      const safety = await effectiveSafetyStock(item, warehouseId, asOfDate);
      const lotSizing: LotSizingInput = {
        rule: (["LOT_FOR_LOT", "FIXED_ORDER_QTY", "ORDER_MULTIPLE", "PERIOD_SUPPLY"] as const).includes(
          item.lotSizingRule as LotSizingInput["rule"],
        )
          ? (item.lotSizingRule as LotSizingInput["rule"])
          : "LOT_FOR_LOT",
        fixedOrderQty: item.fixedOrderQty,
        orderMultiple: item.orderMultiple,
        periodSupplyBuckets: item.periodSupplyBuckets,
      };

      // Substitution (M-09 — the 043-audit item-2 rewiring): the COMPONENT
      // plans with its full demand, then shifts the UNCOVERED substitutable
      // portion to the substitutes (priority order) and RE-PLANS — the
      // substitute rows land on the substitutes' demand (they net later:
      // the substitution edge in the leveling). Pre-fix this block ran on
      // the PARENT (keyed `node = graphNodes.get(itemId)` — the parent's
      // own BOM) and filtered the parent's demand terms by
      // `term.parentItemId ∈ the parent's OWN components` — a key that can
      // never match (a term's parentItemId is its DEMANDING parent, never
      // one of the term holder's components), so engine-level substitution
      // never fired and only the pure kernel was tested. The wiring now
      // keys on the CURRENT item as the COMPONENT: for every parent BOM
      // line whose component is this item AND whose line carries
      // substitutes, this item's uncovered explosion demand from that
      // parent is substitution-eligible.
      let demand = [...(demandByItem.get(itemId) ?? [])];
      let plan = planItemBuckets({
        itemId,
        bucketStarts,
        demand,
        supply: supplyByItem.get(itemId) ?? [],
        safetyStockQty: safety,
        lotSizing,
      });
      const substitutionShifts: {
        substituteItemId: string;
        qty: string;
        recipeItemId: string;
        parentItemId: string | null;
        bucketIndex: number;
      }[] = [];
      // parentItemId → the ordered substitutes of the parent's line whose
      // component is THIS item (a parent may substitute this component on
      // at most one line — the BOM's one-line-per-component discipline).
      const substitutableByParent = new Map<string, readonly BomSubstitute[]>();
      for (const parentNode of graphNodes.values()) {
        for (const line of parentNode.lines) {
          if (line.componentItemId !== itemId) continue;
          const subs = substitutionsByLine.get(line.lineId);
          if (subs !== undefined && subs.length > 0) {
            substitutableByParent.set(parentNode.itemId, subs);
          }
        }
      }
      if (substitutableByParent.size > 0) {
        let mutated = false;
        for (let index = 0; index < plan.buckets.length; index += 1) {
          const bucket = plan.buckets[index]!;
          if (new Decimal(bucket.netRequirement).lessThanOrEqualTo(0)) continue;
          let netRemaining = new Decimal(bucket.netRequirement);
          const candidates = demand
            .filter(
              (term) =>
                term.bucketIndex === index && substitutableByParent.has(term.parentItemId ?? ""),
            )
            .sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : (a.parentItemId ?? "") < (b.parentItemId ?? "") ? -1 : 1));
          for (const term of candidates) {
            if (netRemaining.lessThanOrEqualTo(0)) break;
            const substitutes = substitutableByParent.get(term.parentItemId!)!;
            const uncovered = Decimal.min(netRemaining, new Decimal(term.qty));
            const split = resolveSubstitutions({
              lineGrossQty: term.qty,
              uncoveredQty: uncovered.toFixed(6),
              substitutes,
            });
            if (split === undefined) continue;
            // Reduce this term by the substituted amount; the legs land
            // on the substitutes' demand. The term KEEPS its lineage
            // (substitutes) even when the retained qty hits zero — the
            // snapshot row then records the resolved-away demand (a
            // qty-0 BOM_EXPLOSION row carrying where the demand went),
            // never a silent drop.
            const shifted = new Decimal(term.qty).minus(new Decimal(split.primaryQty));
            if (shifted.lessThanOrEqualTo(0)) continue;
            term.qty = split.primaryQty;
            const priorLegs = Array.isArray(term.substitutes)
              ? (term.substitutes as { itemId: string; qty: string }[])
              : [];
            term.substitutes = [
              ...priorLegs,
              ...split.substituteLegs.map((leg) => ({ itemId: leg.substituteItemId, qty: leg.qty })),
            ];
            mutated = true;
            netRemaining = netRemaining.minus(shifted);
            for (const leg of split.substituteLegs) {
              substitutionShifts.push({
                substituteItemId: leg.substituteItemId,
                qty: leg.qty,
                recipeItemId: itemId,
                parentItemId: term.parentItemId ?? null,
                bucketIndex: index,
              });
            }
          }
        }
        if (mutated) {
          // Keep the qty-0 lineage terms (the resolved-away demand record);
          // they net as zero and ride the snapshot.
          demand = demand.filter(
            (term) =>
              new Decimal(term.qty).greaterThan(0) ||
              (Array.isArray(term.substitutes) && term.substitutes.length > 0),
          );
          plan = planItemBuckets({
            itemId,
            bucketStarts,
            demand,
            supply: supplyByItem.get(itemId) ?? [],
            safetyStockQty: safety,
            lotSizing,
          });
        }
      }

      // Snapshot the item's buckets (demand lines incl. the safety rows;
      // supply lines per term).
      for (const bucket of plan.buckets) {
        for (const term of bucket.demand) {
          // A qty-0 term with substitution lineage STAYS (the resolved-away
          // demand record — where the demand went); a bare qty-0 term is
          // noise.
          const lineage = Array.isArray(term.substitutes) ? term.substitutes.length : 0;
          if (new Decimal(term.qty).lessThanOrEqualTo(0) && lineage === 0) continue;
          demandLineInserts.push({
            runId: run.id,
            warehouseId,
            itemId,
            bucketIndex: bucket.bucketIndex,
            bucketStart: bucket.bucketStart,
            demandKind: term.kind,
            qty: term.qty,
            salesOrderLineId: term.salesOrderLineId ?? null,
            mpsEntryId: term.mpsEntryId ?? null,
            parentItemId: term.parentItemId ?? null,
            substitutedItemId: term.substitutedItemId ?? null,
            substitutes: term.substitutes ?? [],
          });
        }
        for (const term of bucket.supply) {
          supplyLineInserts.push({
            runId: run.id,
            warehouseId,
            itemId,
            bucketIndex: bucket.bucketIndex,
            bucketStart: bucket.bucketStart,
            supplyKind: term.kind,
            qty: term.qty,
            batchId: term.batchId ?? null,
            expiresOn: term.expiresOn ?? null,
            purchaseOrderId: term.purchaseOrderId ?? null,
            productionOrderId: term.productionOrderId ?? null,
            stockTransferId: term.stockTransferId ?? null,
          });
        }
      }

      // The substitution demand rows ride the substitutes' terms.
      for (const shift of substitutionShifts) {
        pushDemand(shift.substituteItemId, {
          itemId: shift.substituteItemId,
          bucketIndex: shift.bucketIndex,
          kind: "SUBSTITUTION",
          qty: shift.qty,
          substitutedItemId: shift.recipeItemId,
          parentItemId: shift.parentItemId,
        });
      }

      // The orders → suggestions (+ explosion + co-product supply).
      const surplusCache = params.allowTransfers ? await store.listWarehouseSurpluses(itemId) : [];
      // The FINITE-surplus draw (the 043-audit item-7 fix): the surplus is
      // a pool, not a fountain — every TRANSFER suggestion drawn against a
      // source warehouse consumes from that warehouse's surplus for the
      // LATER orders of the same item (pre-fix every order re-drew the
      // SAME largest surplus — double-spending the source stock), and one
      // order SPLITS across multiple source warehouses when the largest
      // surplus cannot cover it alone.
      const surplusDrawn = new Map<string, Decimal>();
      // The item's own BOM (a make vs buy decision + the explosion root).
      const node = graphNodes.get(itemId);
      for (const order of plan.orders) {
        const dueDate = order.bucketStart;
        const leadTime = item.leadTimeDays;
        const releaseDate = leadTime === null ? dueDate : addDaysIso(dueDate, -leadTime);
        // The frozen fence: the due date lands inside the item's fence
        // window from as-of (BR-078's planning-side mirror — the flag rides
        // the suggestion; the MPS edit discipline is the service's own).
        const frozenFence = dueDate <= addDaysIso(asOfDate, item.frozenFenceDays);
        const nettingDrillDown = {
          formula: "(MPS + unreserved firm sales + safety gap) − (qualified on-hand − reserved) − (open POs + open MOs + inbound transfers) + in-flight suggestions",
          bucket: { index: order.bucketIndex, start: order.bucketStart },
          net: order.net,
          orderQty: order.qty,
          lotSizing,
          safetyStockQty: safety,
          leadTimeDays: leadTime,
          missingLeadTime: leadTime === null,
          bucketDetail: plan.buckets[order.bucketIndex]!,
        };

        let remainingQty = new Decimal(order.qty);
        if (params.allowTransfers && surplusCache.length > 0) {
          for (const source of surplusCache) {
            if (remainingQty.lessThanOrEqualTo(0)) break;
            const drawn = surplusDrawn.get(source.warehouseId) ?? new Decimal(0);
            const effective = new Decimal(source.surplusQty).minus(drawn);
            if (effective.lessThanOrEqualTo(0)) continue;
            const transferQty = Decimal.min(remainingQty, effective);
            surplusDrawn.set(source.warehouseId, drawn.plus(transferQty));
            suggestionInserts.push({
              runId: run.id,
              itemId,
              warehouseId,
              fromWarehouseId: source.warehouseId,
              suggestionType: "TRANSFER",
              qty: transferQty.toFixed(6),
              uomId: item.baseUomId,
              dueDate,
              releaseDate,
              frozenFence,
              substitutedItemId: null,
              bomId: null,
              netting: nettingDrillDown,
              actorId,
            });
            remainingQty = remainingQty.minus(transferQty);
          }
        }
        if (remainingQty.greaterThan(0)) {
          const isMake = node !== undefined;
          suggestionInserts.push({
            runId: run.id,
            itemId,
            warehouseId,
            fromWarehouseId: null,
            suggestionType: isMake ? "PRODUCTION_ORDER" : "PURCHASE_ORDER",
            qty: remainingQty.toFixed(6),
            uomId: item.baseUomId,
            dueDate,
            releaseDate,
            frozenFence,
            substitutedItemId: null,
            bomId: isMake ? node.bomId : null,
            netting: nettingDrillDown,
            actorId,
          });
          // The make order's explosion demand (M-07/M-08) lands at the
          // order's RELEASE bucket (the parent starts consuming then);
          // the outputs' co-product supply (M-11) lands at the due bucket.
          if (isMake) {
            const releaseBucket = leadTime === null
              ? order.bucketIndex
              : bucketOf(releaseDate);
            const exploded = explodeDemand({
              graph,
              rootItemId: itemId,
              rootQty: remainingQty.toFixed(6),
              resolvedSubstitutions: new Map<string, SubstitutionSplit>(),
              // SINGLE_LEVEL (the 043-audit item-2 fix): the leveled walk
              // explodes each manufactured component's own recipe at ITS
              // turn — recursing here too double-counted deep components.
              singleLevel: true,
            });
            for (const demand of exploded) {
              pushDemand(demand.itemId, {
                itemId: demand.itemId,
                bucketIndex: releaseBucket,
                kind: "BOM_EXPLOSION",
                qty: demand.qty,
                parentItemId: demand.parentItemId,
                substitutes: demand.viaPhantoms.length > 0 ? { viaPhantoms: demand.viaPhantoms } : [],
              });
            }
            const outputs = await store.listBomOutputs(node.bomId);
            for (const output of outputs) {
              if (!planningItems.has(output.itemId)) continue;
              pushSupply(output.itemId, {
                itemId: output.itemId,
                bucketIndex: order.bucketIndex,
                kind: "CO_PRODUCT",
                qty: new Decimal(output.qtyPerOutput).times(remainingQty).toFixed(6),
              });
            }
          }
        }
      }
    }

    // -- the writes: supersede the stale, write the new ------------------
    await store.supersedeSuggestionsForItems({
      itemWarehousePairs: params.scopeItemIds.map((itemId) => ({ itemId, warehouseId })),
      supersededByRunId: run.id,
    });
    if (demandLineInserts.length > 0) await store.insertMrpDemandLines(demandLineInserts);
    if (supplyLineInserts.length > 0) await store.insertMrpSupplyLines(supplyLineInserts);
    const created = await store.insertMrpSuggestions(suggestionInserts);
    return created;
  }

  /**
   * PHASE-063 (W-236 — T-06, D-05): THE SEASONAL DEMAND HOOK — the
   * run's OWN direct demand lifted IN PLACE by the active season's
   * multiplier. THE GATES, in order: (1) the family flag
   * (localization.seasons — W-230's closed catalog, CONSUMED) — an
   * unflagged tenant plans with NO seasonal lift, exactly the pre-wave
   * engine; (2) the store read (ACTIVE packs whose Gregorian window
   * covers the run's as-of date — the "the season is ON" gate; ONE
   * deterministic profile per item, so two overlapping seasons never
   * compound their lifts); (3) the localization module's PURE lift
   * helper (liftDirectTerms) multiplies the profiled item's DIRECT
   * terms (MPS + SALES_ORDER) IN PLACE — the lifted term KEEPS its own
   * kind + lineage verbatim (the committed 0076 demand_kind catalog —
   * MPS · SALES_ORDER · SAFETY_STOCK · BOM_EXPLOSION · SUBSTITUTION —
   * admits no parallel kind: the lift is a multiplier on the direct
   * terms, never a second demand row, and the run's snapshot stays the
   * 043 evidence shape). FAIL-CLOSED INERT: the unflagged path, the
   * no-profile path, and ANY failed read leave the terms untouched —
   * the run itself NEVER breaks (the tafqeet-on-screen precedent).
   */
  private async applySeasonalLift(
    asOf: string,
    demandByItem: ReadonlyMap<string, DemandTerm[]>,
  ): Promise<void> {
    try {
      if (demandByItem.size === 0) {
        return;
      }
      const context = requireTenantContext();
      const entitled = (
        await tenantActiveEntitlements(context.tenantId)
      ).some((row) => row.featureKey === SEASONS_FEATURE_FLAG);
      if (!entitled) {
        return;
      }
      const profiles = await seasonStore.listActiveSeasonProfiles(
        [...demandByItem.keys()],
        asOf,
      );
      if (profiles.length === 0) {
        return;
      }
      const profileByItem = new Map(
        profiles.map((profile) => [profile.itemId, profile]),
      );
      for (const [itemId, terms] of demandByItem) {
        const profile = profileByItem.get(itemId);
        if (profile === undefined) {
          continue;
        }
        // The run's OWN direct demand only (MPS + SALES_ORDER): the
        // lift multiplies the base demand in place — never a
        // kernel-internal term (the safety gap, an explosion leg, or a
        // substitution shift, which are not assembled yet at this
        // point in the run and are never the season's to lift).
        const direct = terms.filter(
          (term) => term.kind === "MPS" || term.kind === "SALES_ORDER",
        );
        if (direct.length === 0) {
          continue;
        }
        const lifted = liftDirectTerms(direct, profile);
        // Splice the lifted terms back into the map's own arrays — the
        // order and the array identity are preserved, so the leveled
        // walk below reads the lifted demand verbatim.
        let cursor = 0;
        for (let index = 0; index < terms.length; index += 1) {
          const term = terms[index]!;
          if (term.kind === "MPS" || term.kind === "SALES_ORDER") {
            terms[index] = lifted[cursor++]!;
          }
        }
      }
    } catch {
      // The fail-closed degrade: a seasonal read never breaks the run —
      // the un-lifted direct demand nets exactly as the pre-wave engine.
    }
  }
}
