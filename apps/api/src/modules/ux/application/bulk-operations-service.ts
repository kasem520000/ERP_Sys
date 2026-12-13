/**
 * PHASE-062 (W-212 — T-04, D-05): THE BULK OPERATIONS SERVICE — the
 * batch plane's validation floor + orchestration (the L1-21 home):
 *
 * - THE ACCEPT FLOOR (createBulkOperation): the op must exist in the
 *   registry; the actor must hold the op's OWN permission key AT
 *   SUBMIT (the server-side half of the intersection law — the client
 *   menu is display-only); the targets are UUID-shaped, deduplicated
 *   in deterministic order, and capped at the op's maxTargets. The
 *   register stores the ACCEPTED job only; the per-row re-check runs
 *   again at EXECUTION (the runner's own floor — never the client's
 *   menu trusted).
 * - THE UNDO FLOOR (undoBulkOperation): the reversal-only composition
 *   — the source's SUCCEEDED rows re-driven through the registry's
 *   reversal op (a NEW bulk_operations row with undo_of set), never a
 *   mutation of applied rows; exactly ONE undo per source (the chain's
 *   own law); the actor must hold the REVERSAL op's permission.
 * - THE CANCEL FLOOR (cancelBulkOperation): pending only (a running
 *   job completes — the honest window the ladder's own letter names).
 *
 * The enqueue rides the reporting token pattern (the JobsService
 * publish behind a narrow interface — the unit spec stubs it without
 * the pg-boss container; pg-boss's own jobId idempotency makes the
 * re-delivery window safe).
 */
import { Inject, Injectable } from "@nestjs/common";

import { DomainError, generateUuidV7 } from "@erp/domain-core";
import { findBulkOperation } from "@erp/contracts";

import { bulkOperationsBySurface } from "../domain/bulk-ops-registry";
import * as store from "../infrastructure/bulk-operations.store";

export class BulkOperationInvalidError extends DomainError {
  constructor(message: string) {
    super("BULK_OPERATION_INVALID", message);
  }
}

export const BULK_JOB_ENQUEUER_TOKEN = "BULK_JOB_ENQUEUER";

export interface BulkJobEnqueuer {
  (input: { queue: string; jobId: string; payload: Record<string, unknown> }): Promise<void>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The submitted job view (the panel's own read). */
export type BulkOperationView = store.BulkOperationRow;

export interface CreateBulkOperationInput {
  readonly op?: unknown;
  readonly targetIds?: unknown;
}

export interface CreateBulkOperationDeps {
  readonly tenantId: string;
  readonly actorId: string;
  /** The caller's effective permission keys (the submit-time floor). */
  readonly permissions: ReadonlySet<string>;
  readonly enqueue: BulkJobEnqueuer;
  readonly now?: () => string;
  readonly newId?: () => string;
}

function toView(row: store.BulkOperationRow): BulkOperationView {
  return row;
}

export async function createBulkOperation(
  deps: CreateBulkOperationDeps,
  input: CreateBulkOperationInput,
): Promise<BulkOperationView> {
  if (typeof input.op !== "string" || input.op === "") {
    throw new BulkOperationInvalidError("op must be a registry operation key");
  }
  const definition = findBulkOperation(input.op);
  if (definition === undefined) {
    throw new BulkOperationInvalidError(`unknown bulk operation ${input.op}`);
  }
  if (!deps.permissions.has(definition.permission)) {
    throw new BulkOperationInvalidError(
      `bulk operation ${input.op} requires ${definition.permission}`,
    );
  }
  if (!Array.isArray(input.targetIds) || input.targetIds.length === 0) {
    throw new BulkOperationInvalidError("targetIds must be a non-empty array of row ids");
  }
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const target of input.targetIds) {
    if (typeof target !== "string" || !UUID.test(target)) {
      throw new BulkOperationInvalidError("targetIds must be UUID-shaped row ids");
    }
    if (!seen.has(target)) {
      seen.add(target);
      deduped.push(target);
    }
  }
  if (deduped.length > definition.maxTargets) {
    throw new BulkOperationInvalidError(
      `bulk operation ${input.op} accepts at most ${definition.maxTargets} targets (got ${deduped.length})`,
    );
  }

  const row = await store.insertBulkOperation({
    id: deps.newId?.() ?? generateUuidV7(),
    createdBy: deps.actorId,
    op: definition.op,
    surfaceKey: definition.surfaceKey,
    targetIds: deduped,
  });
  await deps.enqueue({
    queue: "ux.bulk-operations",
    jobId: row.id,
    payload: { tenantId: deps.tenantId, operationId: row.id },
  });
  return toView(row);
}

export async function listBulkOperations(limit = 20): Promise<BulkOperationView[]> {
  const rows = await store.listRecentBulkOperations(limit);
  return rows.map(toView);
}

export async function readBulkOperation(id: string): Promise<BulkOperationView> {
  const row = await store.findBulkOperationById(id);
  if (row === undefined) {
    throw new BulkOperationInvalidError("bulk operation not found");
  }
  return toView(row);
}

export async function undoBulkOperation(
  deps: Omit<CreateBulkOperationDeps, "now">,
  sourceId: string,
): Promise<BulkOperationView> {
  const source = await store.findBulkOperationById(sourceId);
  if (source === undefined) {
    throw new BulkOperationInvalidError("bulk operation not found");
  }
  if (source.status !== "completed" && source.status !== "completed_with_errors") {
    throw new BulkOperationInvalidError(
      `only a finished job can be undone (status ${source.status})`,
    );
  }
  const definition = findBulkOperation(source.op);
  if (definition === undefined) {
    throw new BulkOperationInvalidError(`unknown bulk operation ${source.op}`);
  }
  if (definition.undoOp === null) {
    throw new BulkOperationInvalidError(`bulk operation ${source.op} carries no undo`);
  }
  const reversal = findBulkOperation(definition.undoOp);
  if (reversal === undefined) {
    throw new BulkOperationInvalidError(`unknown reversal operation ${definition.undoOp}`);
  }
  if (!deps.permissions.has(reversal.permission)) {
    throw new BulkOperationInvalidError(
      `the undo ${reversal.op} requires ${reversal.permission}`,
    );
  }
  const existingUndo = await store.findUndoOf(sourceId);
  if (existingUndo !== undefined) {
    throw new BulkOperationInvalidError("this bulk operation was already undone");
  }
  const succeeded = source.results
    .filter((result) => result.ok === true && typeof result.id === "string")
    .map((result) => result.id as string);
  if (succeeded.length === 0) {
    throw new BulkOperationInvalidError("the source job succeeded on no rows — nothing to undo");
  }

  const row = await store.insertBulkOperation({
    id: deps.newId?.() ?? generateUuidV7(),
    createdBy: deps.actorId,
    op: reversal.op,
    surfaceKey: reversal.surfaceKey,
    targetIds: succeeded,
    undoOf: source.id,
  });
  await deps.enqueue({
    queue: "ux.bulk-operations",
    jobId: row.id,
    payload: { tenantId: deps.tenantId, operationId: row.id },
  });
  return toView(row);
}

export async function cancelBulkOperation(id: string): Promise<BulkOperationView> {
  const cancelled = await store.cancelPendingBulkOperation(id);
  if (cancelled === undefined) {
    throw new BulkOperationInvalidError("only a pending bulk operation can be cancelled");
  }
  return toView(cancelled);
}

/** The per-surface registry read (the client intersection menu's own
 * metadata — display-only, the server re-checks at execution). */
export function surfaceOperations(surfaceKey: string) {
  return bulkOperationsBySurface(surfaceKey);
}

/** Injectable wrapper (the Nest DI shape; the pure functions above stay
 * unit-testable without the container). */
@Injectable()
export class BulkOperationsService {
  constructor(@Inject(BULK_JOB_ENQUEUER_TOKEN) private readonly enqueueJob: BulkJobEnqueuer) {}

  async create(
    deps: Omit<CreateBulkOperationDeps, "enqueue">,
    input: CreateBulkOperationInput,
  ): Promise<BulkOperationView> {
    return createBulkOperation({ ...deps, enqueue: this.enqueueJob }, input);
  }

  async undo(
    deps: Omit<CreateBulkOperationDeps, "enqueue" | "now">,
    sourceId: string,
  ): Promise<BulkOperationView> {
    return undoBulkOperation({ ...deps, enqueue: this.enqueueJob }, sourceId);
  }

  async cancel(id: string): Promise<BulkOperationView> {
    return cancelBulkOperation(id);
  }

  async list(limit = 20): Promise<BulkOperationView[]> {
    return listBulkOperations(limit);
  }

  async read(id: string): Promise<BulkOperationView> {
    return readBulkOperation(id);
  }
}
