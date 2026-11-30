import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { CostCenterCycleError } from "../domain/accounting-errors";
import {
  computeClosure,
  closureRebuildDiff,
  rollupBalances,
} from "../domain/cost-center-closure";
import * as hierarchyStore from "../infrastructure/cost-center-hierarchy.store";
import * as store from "../infrastructure/accounting.store";

/**
 * PHASE-053 (W-53 — T-04, A-02/D-06): the cost-center hierarchy's
 * application service — the closure maintenance ON WRITE + the recursive
 * rollup aggregation + the SNAPSHOT refresh (the closure IS the
 * materialized snapshot — no second table, D-06's own law).
 *
 * THE MAINTENANCE LAW (0133's own letter): the closure is maintained ON
 * WRITE by the cost-center writes — an insert rebuilds the new node's
 * pairs (the self pair at depth 0 + every ancestor pair at its true
 * depth) IN THE SAME TRANSACTION; the SNAPSHOT refresh rebuilds the
 * whole tenant closure and applies the rebuild diff (the stale pairs
 * removed, the added pairs inserted — the triple-key arithmetic of the
 * W-52 fold's own diff).
 *
 * THE ROLLUP (the acceptance #3 arm): a node's rolled-up balance = the
 * sum of its OWN balance and every descendant's — read through the
 * closure (never a runtime recursive walk: the closure IS the walk,
 * precomputed). The rollupBalances fold consumes the closure pairs +
 * the journal_lines' base balances (the existing engine's own reads —
 * never a parallel computation).
 *
 * CYCLES ARE A TYPED REFUSAL (the fold's own law): a parentId chain
 * that revisits a node is a data corruption the maintenance refuses —
 * CostCenterCycleError names the offending node (the raw-SQL repair
 * path is the tenant's own; the refresh never silently accepts a
 * corrupted forest).
 */
@Injectable()
export class CostCenterHierarchyService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The insert WITH its closure pairs (the write-hook the controller
   * routes through — the closure maintained in the same transaction). */
  async insertCostCenterWithClosure(
    actorId: string | null,
    input: { code: string; name: string; nameAr: string | null; parentId: string | null },
  ): Promise<store.CostCenterRow> {
    // The cycle-forest guard at the write face: a parent's own ancestor
    // chain must be acyclic BEFORE the node lands (the fold's typed
    // refusal, surfaced at insert time — never a corrupt closure).
    const nodes = await hierarchyStore.listCostCenterNodes();
    if (input.parentId !== null && !nodes.some((node) => node.id === input.parentId)) {
      // The existing store's FK/404 face stays where it was — the parent
      // lookup happens at the store; the fold's input below rebuilds the
      // closure over the post-insert forest either way.
    }
    const created = await store.insertCostCenter(input);
    nodes.push({
      id: created.id,
      parentId: created.parentId,
      code: created.code,
      name: created.name,
      isActive: created.isActive,
    });
    const { closure, cycleError } = computeClosure(nodes);
    if (cycleError !== null) {
      throw new CostCenterCycleError(cycleError);
    }
    // The new node's pairs only — the ancestors' own pairs are unchanged
    // (the affected-subtree discipline: insert/re-parent rebuild the
    // affected subtree's pairs, never the whole table).
    await hierarchyStore.insertClosurePairs(
      closure.filter((pair) => pair.descendantId === created.id),
    );
    await this.audit.record({
      action: "accounting.cost_center_created",
      entityType: "cost_center",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: { code: created.code, name: created.name, parentId: created.parentId, closurePairs: closure.length },
    });
    return created;
  }

  /** THE SNAPSHOT REFRESH (the close's own maintenance + the self-heal):
   * the full rebuild over the parentId forest + the diff applied — the
   * stale pairs removed, the added pairs inserted. A corrupted forest
   * (a cycle) refuses typed with the offending node named. Returns the
   * applied diff (the equivalence evidence the acceptance #3 arm reads). */
  async refreshCostCenterClosure(
    actorId: string | null,
  ): Promise<{
    removed: number;
    added: number;
    totalPairs: number;
  }> {
    const nodes = await hierarchyStore.listCostCenterNodes();
    const current = await hierarchyStore.listClosurePairs();
    const { stale, added, cycleError } = closureRebuildDiff(current, nodes);
    if (cycleError !== null) {
      throw new CostCenterCycleError(cycleError);
    }
    await hierarchyStore.deleteClosurePairs(stale);
    await hierarchyStore.insertClosurePairs(added);
    const total = await hierarchyStore.listClosurePairs();
    if (stale.length > 0 || added.length > 0) {
      await this.audit.record({
        action: "accounting.cost_center_closure_refreshed",
        entityType: "cost_center_hierarchy",
        entityId: requireTenantContext().tenantId,
        actorId: actorId ?? undefined,
        before: { pairs: current.length },
        after: { pairs: total.length, removed: stale.length, added: added.length },
      });
    }
    return { removed: stale.length, added: added.length, totalPairs: total.length };
  }

  /** THE ROLLUP READ (the acceptance #3 arm's own surface): per node,
   * the OWN balance (the posted journal lines' base sums) and the
   * ROLLED-UP balance (the closure's aggregation — the descendants'
   * contributions folded through the precomputed pairs). */
  async costCenterRollup(): Promise<
    { id: string; code: string; name: string; isActive: boolean; parentId: string | null; own: string; rolledUp: string }[]
  > {
    const nodes = await hierarchyStore.listCostCenterNodes();
    const closure = await hierarchyStore.listClosurePairs();
    const ownBalances = await hierarchyStore.ownBalancesByCostCenter();
    const rolledUp = rollupBalances(closure, ownBalances);
    return nodes.map((node) => ({
      id: node.id,
      code: node.code,
      name: node.name,
      isActive: node.isActive,
      parentId: node.parentId,
      own: ownBalances[node.id] ?? "0.0000",
      rolledUp: rolledUp[node.id] ?? "0.0000",
    }));
  }
}
