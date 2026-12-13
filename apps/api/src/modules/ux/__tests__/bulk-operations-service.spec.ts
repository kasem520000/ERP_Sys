import { beforeEach, describe, expect, it, vi } from "vitest";

import { BULK_OPERATIONS, findBulkOperation } from "@erp/contracts";

import {
  createBulkOperation,
  undoBulkOperation,
} from "../application/bulk-operations-service";
import { guardBulkTarget } from "../domain/bulk-ops-registry";
import * as store from "../infrastructure/bulk-operations.store";

/**
 * PHASE-062 (W-212 — T-04, D-05): the bulk operations service's
 * VALIDATION FLOOR + the undo composition's own floors + the domain
 * guard's per-row predicate. The store is MOCKED (the undo arms need a
 * controlled source row); the create arms follow the W-211 pattern —
 * the store's own context error (never the validation error) proves
 * the floor ACCEPTED the legal shape.
 */

vi.mock("../infrastructure/bulk-operations.store", () => ({
  insertBulkOperation: vi.fn(async (input: { id: string; op: string; surfaceKey: string; targetIds: string[]; undoOf?: string | null }) => ({
    id: input.id,
    createdBy: "u1",
    op: input.op,
    surfaceKey: input.surfaceKey,
    targetIds: input.targetIds,
    params: {},
    status: "pending",
    progressDone: 0,
    progressTotal: input.targetIds.length,
    results: [],
    undoOf: input.undoOf ?? null,
    error: null,
    startedAt: null,
    finishedAt: null,
    createdAt: "2026-12-14T00:00:00Z",
  })),
  findBulkOperationById: vi.fn(),
  listRecentBulkOperations: vi.fn(),
  claimPendingBulkOperation: vi.fn(),
  bumpBulkProgress: vi.fn(),
  finishBulkOperation: vi.fn(),
  cancelPendingBulkOperation: vi.fn(),
  findUndoOf: vi.fn(),
}));

const T1 = "018f8000-0000-7000-8000-000000000001";
const T2 = "018f8000-0000-7000-8000-000000000002";
const JOB = "018f9000-0000-7000-8000-00000000000a";

const DEPS = {
  tenantId: "t1",
  actorId: "u1",
  permissions: new Set(["ux.bulk-operations.execute", "partners.update", "partners.archive"]),
  enqueue: vi.fn(async () => undefined),
  newId: () => JOB,
};

beforeEach(() => {
  vi.clearAllMocks();
  // The stateful probes' clean defaults (the factory impls survive the
  // clear; the resolved values do not — re-pinned per arm).
  vi.mocked(store.findUndoOf).mockResolvedValue(undefined);
  vi.mocked(store.findBulkOperationById).mockReset();
});

describe("PHASE-062 W-212 the create validation floor", () => {
  it("REFUSES an unknown op (the registry's typed refusal)", async () => {
    await expect(
      createBulkOperation(DEPS, { op: "partners.explode", targetIds: [T1] }),
    ).rejects.toMatchObject({ code: "BULK_OPERATION_INVALID" });
  });

  it("REFUSES an empty target set", async () => {
    await expect(
      createBulkOperation(DEPS, { op: "partners.activate", targetIds: [] }),
    ).rejects.toMatchObject({ code: "BULK_OPERATION_INVALID" });
  });

  it("REFUSES a non-UUID target id (never a string reaches the register)", async () => {
    await expect(
      createBulkOperation(DEPS, { op: "partners.activate", targetIds: ["not-a-uuid"] }),
    ).rejects.toMatchObject({ code: "BULK_OPERATION_INVALID" });
    await expect(
      createBulkOperation(DEPS, { op: "partners.activate", targetIds: [42] }),
    ).rejects.toMatchObject({ code: "BULK_OPERATION_INVALID" });
  });

  it("REFUSES a target set over the op's ceiling (the runner's own budget)", async () => {
    const many = Array.from({ length: 201 }, (_, i) =>
      `018f8000-0000-7000-8000-${String(i).padStart(12, "0")}`,
    );
    await expect(
      createBulkOperation(DEPS, { op: "partners.activate", targetIds: many }),
    ).rejects.toMatchObject({ code: "BULK_OPERATION_INVALID" });
  });

  it("REFUSES the act when the caller holds the runner key but NOT the op's own key (the intersection law's submit floor)", async () => {
    const without = { ...DEPS, permissions: new Set(["ux.bulk-operations.execute"]) };
    await expect(
      createBulkOperation(without, { op: "partners.archive", targetIds: [T1] }),
    ).rejects.toMatchObject({ code: "BULK_OPERATION_INVALID" });
  });

  it("ACCEPTS the legal shape: the register stores the ACCEPTED job + the enqueue rides the job id (pg-boss idempotency)", async () => {
    const row = await createBulkOperation(DEPS, { op: "partners.activate", targetIds: [T1, T2] });
    expect(store.insertBulkOperation).toHaveBeenCalledWith(
      expect.objectContaining({ op: "partners.activate", surfaceKey: "partners.list" }),
    );
    expect(row.progressTotal).toBe(2);
    expect(DEPS.enqueue).toHaveBeenCalledWith({
      queue: "ux.bulk-operations",
      jobId: JOB,
      payload: { tenantId: "t1", operationId: JOB },
    });
  });

  it("DEDUPES the targets in deterministic order (the duplicate id counts once)", async () => {
    await createBulkOperation(DEPS, { op: "partners.activate", targetIds: [T1, T2, T1] });
    expect(store.insertBulkOperation).toHaveBeenCalledWith(
      expect.objectContaining({ targetIds: [T1, T2] }),
    );
  });
});

describe("PHASE-062 W-212 the undo composition floors (FD-10 — reversal-only)", () => {
  function sourceRow(overrides: Partial<store.BulkOperationRow>): store.BulkOperationRow {
    return {
      id: "src-1",
      createdBy: "u1",
      op: "partners.deactivate",
      surfaceKey: "partners.list",
      targetIds: [T1, T2],
      params: {},
      status: "completed",
      progressDone: 2,
      progressTotal: 2,
      results: [
        { id: T1, ok: true },
        { id: T2, ok: false, error: "row status INACTIVE is outside the operation's applicability (ACTIVE)" },
      ],
      undoOf: null,
      error: null,
      startedAt: "2026-12-14T00:00:00Z",
      finishedAt: "2026-12-14T00:00:01Z",
      createdAt: "2026-12-14T00:00:00Z",
      ...overrides,
    };
  }

  it("REFUSES a pending source (only a finished job can be undone)", async () => {
    vi.mocked(store.findBulkOperationById).mockResolvedValue(
      sourceRow({ status: "pending" }),
    );
    await expect(undoBulkOperation(DEPS, "src-1")).rejects.toMatchObject({
      code: "BULK_OPERATION_INVALID",
    });
  });

  it("REFUSES the irreversible op (partners.archive carries no undo — never a fake affordance)", async () => {
    vi.mocked(store.findBulkOperationById).mockResolvedValue(
      sourceRow({ op: "partners.archive", results: [{ id: T1, ok: true }] }),
    );
    await expect(undoBulkOperation(DEPS, "src-1")).rejects.toMatchObject({
      code: "BULK_OPERATION_INVALID",
    });
  });

  it("REFUSES an already-undone source (exactly one undo — the chain's own law)", async () => {
    vi.mocked(store.findBulkOperationById).mockResolvedValue(sourceRow({}));
    vi.mocked(store.findUndoOf).mockResolvedValue(sourceRow({ id: "undo-1", undoOf: "src-1" }));
    await expect(undoBulkOperation(DEPS, "src-1")).rejects.toMatchObject({
      code: "BULK_OPERATION_INVALID",
    });
  });

  it("REFUSES when the source succeeded on no rows (nothing to reverse)", async () => {
    vi.mocked(store.findBulkOperationById).mockResolvedValue(
      sourceRow({ status: "completed_with_errors", results: [{ id: T1, ok: false, error: "x" }] }),
    );
    await expect(undoBulkOperation(DEPS, "src-1")).rejects.toMatchObject({
      code: "BULK_OPERATION_INVALID",
    });
  });

  it("REFUSES the reversal when the caller lacks the REVERSAL op's own key", async () => {
    vi.mocked(store.findBulkOperationById).mockResolvedValue(sourceRow({}));
    const without = { ...DEPS, permissions: new Set(["ux.bulk-operations.execute", "partners.archive"]) };
    await expect(undoBulkOperation(without, "src-1")).rejects.toMatchObject({
      code: "BULK_OPERATION_INVALID",
    });
  });

  it("COMPOSES the reversal job over the SUCCEEDED rows only (a NEW row, undo_of set, never a mutation)", async () => {
    vi.mocked(store.findBulkOperationById).mockResolvedValue(sourceRow({}));
    const row = await undoBulkOperation(DEPS, "src-1");
    expect(store.insertBulkOperation).toHaveBeenCalledWith(
      expect.objectContaining({
        op: "partners.activate",
        surfaceKey: "partners.list",
        targetIds: [T1],
        undoOf: "src-1",
      }),
    );
    expect(row.op).toBe("partners.activate");
    expect(row.undoOf).toBe("src-1");
    expect(DEPS.enqueue).toHaveBeenCalledWith({
      queue: "ux.bulk-operations",
      jobId: JOB,
      payload: { tenantId: "t1", operationId: JOB },
    });
  });
});

describe("PHASE-062 W-212 the domain registry + the per-row guard", () => {
  it("the registry's undo vocabulary is closed (every undoOp names a sibling op)", () => {
    for (const entry of BULK_OPERATIONS) {
      if (entry.undoOp !== null) {
        expect(findBulkOperation(entry.undoOp)).toBeDefined();
      }
    }
  });

  it("the status flips are MUTUALLY reversing (the reversal's reversal is the source)", () => {
    const activate = findBulkOperation("partners.activate");
    const deactivate = findBulkOperation("partners.deactivate");
    expect(activate?.undoOp).toBe("partners.deactivate");
    expect(deactivate?.undoOp).toBe("partners.activate");
  });

  it("the guard refuses an archived row on a live-only op", () => {
    expect(guardBulkTarget("partners.archive", { id: T1, status: "ACTIVE", deletedAt: "x" })).toBe(
      "row is archived",
    );
  });

  it("the guard refuses a row outside the op's applicability (the re-check's own letter)", () => {
    const error = guardBulkTarget("partners.activate", { id: T1, status: "ACTIVE", deletedAt: null });
    expect(error).toContain("outside the operation's applicability");
  });

  it("the guard passes the applicable row", () => {
    expect(
      guardBulkTarget("partners.activate", { id: T1, status: "INACTIVE", deletedAt: null }),
    ).toBeNull();
    expect(guardBulkTarget("partners.archive", { id: T1, status: "ACTIVE", deletedAt: null })).toBeNull();
  });
});
