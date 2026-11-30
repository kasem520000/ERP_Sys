import { describe, expect, it } from "vitest";

import {
  closureRebuildDiff,
  computeClosure,
  liveRecursiveRollup,
  rollupBalances,
  type ClosureNode,
} from "./cost-center-closure";

/**
 * PHASE-053 (W-52 — the unit-first law) the closure/rollup fold's own
 * proofs (the acceptance #3 arm's pure half): the closure shape, the
 * cycle refusal, the rollup exactness, and THE SNAPSHOT-EQUIVALENCE
 * property (the closure-based rollup equals the live recursive walk —
 * the property test over generated forests).
 */

/** A three-level tree: ROOT → MID1 → LEAF1, ROOT → MID2 → LEAF2. */
const TREE: readonly ClosureNode[] = [
  { id: "root", parentId: null },
  { id: "mid1", parentId: "root" },
  { id: "leaf1", parentId: "mid1" },
  { id: "mid2", parentId: "root" },
  { id: "leaf2", parentId: "mid2" },
];

describe("computeClosure (the transitive closure)", () => {
  it("the self pairs at depth 0", () => {
    const { closure, cycleError } = computeClosure(TREE);
    expect(cycleError).toBeNull();
    for (const node of TREE) {
      expect(closure).toContainEqual({ ancestorId: node.id, descendantId: node.id, depth: 0 });
    }
  });

  it("the three-level tree carries the true ancestor depths (the §6 #3 scenario)", () => {
    const { closure } = computeClosure(TREE);
    expect(closure).toContainEqual({ ancestorId: "root", descendantId: "mid1", depth: 1 });
    expect(closure).toContainEqual({ ancestorId: "root", descendantId: "leaf1", depth: 2 });
    expect(closure).toContainEqual({ ancestorId: "mid1", descendantId: "leaf1", depth: 1 });
    expect(closure).toContainEqual({ ancestorId: "root", descendantId: "leaf2", depth: 2 });
    expect(closure).toContainEqual({ ancestorId: "mid2", descendantId: "leaf2", depth: 1 });
    // The sibling isolation: mid1 is NEVER an ancestor of leaf2.
    expect(closure.find((p) => p.ancestorId === "mid1" && p.descendantId === "leaf2")).toBeUndefined();
    // 5 self pairs + (root:4) + (mid1:1) + (mid2:1) = 11 pairs.
    expect(closure).toHaveLength(11);
  });

  it("a parent cycle is the typed refusal naming the node (never a loop)", () => {
    const cyclic: readonly ClosureNode[] = [
      { id: "a", parentId: "b" },
      { id: "b", parentId: "a" },
    ];
    const { closure, cycleError } = computeClosure(cyclic);
    expect(cycleError).not.toBeNull();
    expect(closure).toEqual([]);
  });
});

describe("rollupBalances (the closure-based aggregation)", () => {
  it("the child balances aggregate to the parents EXACTLY (the §6 #3 scenario)", () => {
    const { closure } = computeClosure(TREE);
    const rollup = rollupBalances(closure, {
      leaf1: "100.0000",
      leaf2: "50.0000",
      mid1: "10.0000",
      mid2: "5.0000",
      root: "1.0000",
    });
    expect(rollup.mid1).toBe("110.0000"); // own 10 + leaf1 100
    expect(rollup.mid2).toBe("55.0000"); // own 5 + leaf2 50
    expect(rollup.root).toBe("166.0000"); // own 1 + mid1 110 + mid2 55
    expect(rollup.leaf1).toBe("100.0000");
    expect(rollup.leaf2).toBe("50.0000");
  });

  it("nodes absent from the balances contribute zero (the honest default)", () => {
    const { closure } = computeClosure(TREE);
    const rollup = rollupBalances(closure, { leaf1: "25.0000" });
    expect(rollup.mid1).toBe("25.0000");
    expect(rollup.root).toBe("25.0000");
    expect(rollup.mid2).toBe("0.0000");
  });
});

describe("THE SNAPSHOT-EQUIVALENCE PROPERTY (the closure = the live walk)", () => {
  /** A deterministic generated forest: 24 nodes in three level-groups
   * over two roots — the property's own fixture (the closure-based
   * rollup must equal the live recursive computation for EVERY
   * forest, the acceptance #3 law's pure half). */
  function generatedForest(): { nodes: readonly ClosureNode[]; balances: Record<string, string> } {
    const nodes: ClosureNode[] = [
      { id: "r1", parentId: null },
      { id: "r2", parentId: null },
    ];
    const balances: Record<string, string> = { r1: "10.5000", r2: "3.2500" };
    let index = 0;
    for (const parent of ["r1", "r1", "r1", "r2", "r2"]) {
      const mid = `m${index}`;
      nodes.push({ id: mid, parentId: parent });
      balances[mid] = `${index + 1}.1250`;
      for (let leaf = 0; leaf < 3; leaf += 1) {
        const leafId = `m${index}_l${leaf}`;
        nodes.push({ id: leafId, parentId: mid });
        balances[leafId] = `${(index + 1) * 7 + leaf}.0625`;
      }
      index += 1;
    }
    return { nodes, balances };
  }

  it("the closure-based rollup equals the live recursive walk (the property)", () => {
    const { nodes, balances } = generatedForest();
    const { closure } = computeClosure(nodes);
    const viaClosure = rollupBalances(closure, balances);
    const viaLive = liveRecursiveRollup(nodes, balances);
    expect(viaClosure).toEqual(viaLive);
  });

  it("the rebuild after a re-parent produces only the true diff (the maintenance set)", () => {
    // Re-parent mid2 from root under mid1: leaf2's ancestors change.
    const reParented = TREE.map((node) =>
      node.id === "mid2" ? { ...node, parentId: "mid1" } : node,
    );
    const before = computeClosure(TREE).closure;
    const { stale, added, cycleError } = closureRebuildDiff(before, reParented);
    expect(cycleError).toBeNull();
    // The stale pairs: (root, mid2) and (root, leaf2) at their OLD
    // depths (a depth change replaces the row — the triple-key law).
    expect(stale).toContainEqual({ ancestorId: "root", descendantId: "mid2", depth: 1 });
    expect(stale).toContainEqual({ ancestorId: "root", descendantId: "leaf2", depth: 2 });
    // The added pairs: (mid1, mid2) and (mid1, leaf2), and the new
    // deeper root pairs.
    expect(added).toContainEqual({ ancestorId: "mid1", descendantId: "mid2", depth: 1 });
    expect(added).toContainEqual({ ancestorId: "mid1", descendantId: "leaf2", depth: 2 });
    expect(added).toContainEqual({ ancestorId: "root", descendantId: "leaf2", depth: 3 });
    expect(added).toContainEqual({ ancestorId: "root", descendantId: "mid2", depth: 2 });
    // The rollup equivalence STILL holds after the re-parent.
    const balances = { root: "1.0000", mid1: "10.0000", mid2: "5.0000", leaf1: "100.0000", leaf2: "50.0000" };
    const after = computeClosure(reParented).closure;
    expect(rollupBalances(after, balances)).toEqual(liveRecursiveRollup(reParented, balances));
  });
});
