/**
 * PHASE-053 (W-52 — the unit-first law, 2026-11-30) THE
 * CLOSURE/ROLLUP FOLD (A-02/D-06 — a PURE fold: no infrastructure, no
 * SQL, zero Date.now()): the cost-center hierarchy's transitive
 * closure maintenance + the recursive rollup aggregation + the
 * snapshot-equivalence proof.
 *
 * THE CLOSURE (`computeClosure`): the (ancestor, descendant, depth)
 * pairs over the existing `cost_centers.parentId` edges — a node is
 * its own ancestor at depth 0; every true ancestor at its true depth.
 * This is the MATERIALIZED SNAPSHOT the 0133 table stores: maintained
 * on write (the insert/re-parent/delete rebuilds the affected
 * subtree's pairs in the same transaction), refreshed at close.
 *
 * THE ROLLUP (`rollupBalances`): a node's rolled-up balance = the sum
 * of ITS OWN balance and every DESCENDANT's balance — read through
 * the closure (never a runtime recursive walk: the closure IS the
 * walk, precomputed). The acceptance #3 law: the closure-based rollup
 * EQUALS the live recursive computation (the snapshot-equivalence
 * property this fold's spec proves over generated trees).
 *
 * THE MAINTENANCE (`closureRebuildDiff`): the stale-pair removal set
 * — the pairs in the CURRENT snapshot that the REBUILT closure no
 * longer contains (a re-parented subtree leaves its old ancestors'
 * pairs behind; the derived cache's DELETE set, the 0133 rebuild's
 * own arithmetic).
 *
 * Decimal policy (ADR-0009): the rollup sums ride @erp/domain-core's
 * exact Decimal over canonical 4-dp strings — never binary floats.
 */

import { Decimal } from "@erp/domain-core";

/** A cost-center node (the parentId substrate — the existing table's
 * own shape, read by the service layer; the fold stays pure). */
export interface ClosureNode {
  readonly id: string;
  readonly parentId: string | null;
}

/** A closure pair (the 0133 table's own shape). */
export interface ClosurePair {
  readonly ancestorId: string;
  readonly descendantId: string;
  readonly depth: number;
}

function pairKey(pair: ClosurePair): string {
  return `${pair.ancestorId}>${pair.descendantId}`;
}

/** The FULL triple key (the diff's own plane: a depth CHANGE is a
 * row replacement — the stale set carries the old-depth pair, the
 * added set the new-depth one; the pair-only key would silently
 * keep the stale depth). */
function tripleKey(pair: ClosurePair): string {
  return `${pair.ancestorId}>${pair.descendantId}@${pair.depth}`;
}

/**
 * The transitive closure over the parentId forest. CYCLES ARE A
 * TYPED REFUSAL (never an infinite loop): a parentId chain that
 * revisits a node is a data corruption the maintenance must refuse —
 * `cycleError` names the offending node.
 */
export function computeClosure(
  nodes: readonly ClosureNode[],
): { readonly closure: readonly ClosurePair[]; readonly cycleError: string | null } {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const pairs = new Map<string, ClosurePair>();
  const seen = new Set<string>();

  for (const node of nodes) {
    // Walk up from this node, collecting ancestors at increasing depth.
    let cursor = node;
    let depth = 0;
    seen.clear();
    while (cursor !== undefined) {
      const key = pairKey({ ancestorId: cursor.id, descendantId: node.id, depth });
      const existing = pairs.get(key);
      if (existing === undefined || existing.depth > depth) {
        pairs.set(key, { ancestorId: cursor.id, descendantId: node.id, depth });
      }
      if (seen.has(cursor.id)) {
        return { closure: [], cycleError: cursor.id };
      }
      seen.add(cursor.id);
      if (cursor.parentId === null) {
        break;
      }
      const parent = byId.get(cursor.parentId);
      if (parent === undefined) {
        // A dangling parentId (the parent row deleted without the
        // closure rebuild) — treated as a root, the honest degradation
        // the maintenance reconciles at its next rebuild.
        break;
      }
      cursor = parent;
      depth += 1;
    }
  }

  const closure = [...pairs.values()].sort(
    (a, b) =>
      a.ancestorId.localeCompare(b.ancestorId) ||
      a.descendantId.localeCompare(b.descendantId) ||
      a.depth - b.depth,
  );
  return { closure, cycleError: null };
}

/**
 * The rollup: each node's aggregated balance over the closure — its
 * own balance plus every descendant's (the pairs' ancestor axis).
 * Nodes absent from `leafBalances` contribute zero (the honest
 * default for a balanced subtree with no own postings).
 */
export function rollupBalances(
  closure: readonly ClosurePair[],
  ownBalances: Readonly<Record<string, string>>,
): Readonly<Record<string, string>> {
  const totals = new Map<string, Decimal>();
  const own = (id: string): Decimal =>
    ownBalances[id] === undefined ? new Decimal("0.0000") : new Decimal(ownBalances[id]);
  // The self pairs (depth 0) carry each node's own balance — the walk
  // adds every descendant's own figure to each ancestor's running
  // total (NEVER a pre-seeded own figure: the self pair is the single
  // seat of the own contribution, the double-count law).
  for (const pair of closure) {
    const current = totals.get(pair.ancestorId) ?? new Decimal("0.0000");
    totals.set(pair.ancestorId, current.plus(own(pair.descendantId)));
  }
  const result: Record<string, string> = {};
  for (const [id, total] of totals) {
    result[id] = total.toFixed(4);
  }
  return result;
}

/** The LIVE recursive computation (the acceptance #3 equivalence's
 * own comparator — the walk the closure replaces, kept as the proof's
 * oracle: `rollupBalances(computeClosure(nodes), balances)` must
 * equal `liveRecursiveRollup(nodes, balances)` for every forest). */
export function liveRecursiveRollup(
  nodes: readonly ClosureNode[],
  ownBalances: Readonly<Record<string, string>>,
): Readonly<Record<string, string>> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const childrenOf = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parentId === null) continue;
    const bucket = childrenOf.get(node.parentId) ?? [];
    bucket.push(node.id);
    childrenOf.set(node.parentId, bucket);
  }
  const own = (id: string): Decimal =>
    ownBalances[id] === undefined ? new Decimal("0.0000") : new Decimal(ownBalances[id]);
  const memo = new Map<string, Decimal>();
  const rollupOf = (id: string, visiting: Set<string>): Decimal => {
    const cached = memo.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return new Decimal("0.0000");
    visiting.add(id);
    let total = own(id);
    for (const child of childrenOf.get(id) ?? []) {
      total = total.plus(rollupOf(child, visiting));
    }
    visiting.delete(id);
    memo.set(id, total);
    return total;
  };
  const result: Record<string, string> = {};
  for (const node of nodes) {
    result[node.id] = rollupOf(node.id, new Set()).toFixed(4);
  }
  void byId;
  return result;
}

/** The rebuild's stale-pair removal set: the pairs present in the
 * CURRENT snapshot but absent from the REBUILT closure (the DELETE
 * set the 0133 maintenance runs — the derived cache's own diff; the
 * comparison is over the FULL triple: a depth change replaces the
 * row, never silently keeps the stale depth). */
export function closureRebuildDiff(
  current: readonly ClosurePair[],
  nodes: readonly ClosureNode[],
): { readonly stale: readonly ClosurePair[]; readonly added: readonly ClosurePair[]; readonly cycleError: string | null } {
  const rebuilt = computeClosure(nodes);
  if (rebuilt.cycleError !== null) {
    return { stale: [], added: [], cycleError: rebuilt.cycleError };
  }
  const rebuiltKeys = new Set(rebuilt.closure.map(tripleKey));
  const currentKeys = new Map(current.map((pair) => [tripleKey(pair), pair]));
  const stale = current.filter((pair) => !rebuiltKeys.has(tripleKey(pair)));
  const added = rebuilt.closure.filter((pair) => !currentKeys.has(tripleKey(pair)));
  return { stale, added, cycleError: null };
}
