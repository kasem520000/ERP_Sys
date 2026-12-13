/**
 * PHASE-062 (W-212 — T-04, D-05): THE BULK OPERATIONS DOMAIN REGISTRY —
 * the server-side half of the per-surface operation vocabulary. The
 * BINDING data (op/permission/undoOp/appliesTo) lives in
 * @erp/contracts (bulk-operations.ts — the NAV_ITEMS shape: both planes
 * consume the same source); this file extends it with the EXECUTION
 * floor:
 *
 * - `guardBulkTarget(op, row)` — the per-row permission/state re-check
 *   (D-05's own letter): the same predicate the client rule encodes,
 *   re-derived from the row's live state; a failing row surfaces its
 *   typed per-row error in the job's results (the honest
 *   completed_with_errors ladder), never a silently dropped row.
 *
 * The registry deliberately carries NO executor: the pg-boss runner
 * (infrastructure/bulk-operations.job.ts) maps the op key onto the
 * EXISTING service seams (PartnerService.update's status axis ·
 * PartnerService.archive) — the per-row act is the same act the
 * single-row surface performs, with its audit event and its CDC
 * emission, never a second write path.
 */
import { findBulkOperation, type BulkOperationSummary } from "@erp/contracts";

export type BulkOperationDefinition = BulkOperationSummary;

/** The per-row guard input — the target's own live state. */
export interface BulkTargetState {
  readonly id: string;
  readonly status: string;
  readonly deletedAt: string | null;
}

/** The per-row guard result — null = applicable; a string = the typed
 * per-row error the job's results surface (the honest ladder). */
export function guardBulkTarget(op: string, row: BulkTargetState): string | null {
  const definition = findBulkOperation(op);
  if (definition === undefined) {
    return `unknown operation ${op}`;
  }
  if (definition.appliesTo.archived === false && row.deletedAt !== null) {
    return "row is archived";
  }
  if (definition.appliesTo.archived === true && row.deletedAt === null) {
    return "row is not archived";
  }
  if (
    definition.appliesTo.statuses.length > 0 &&
    !definition.appliesTo.statuses.includes(row.status)
  ) {
    return `row status ${row.status} is outside the operation's applicability (${definition.appliesTo.statuses.join("|")})`;
  }
  return null;
}

/** The registry lookups (the API plane's own re-export of the contracts
 * index — the single source of truth, never a copy). */
export { findBulkOperation, bulkOperationsBySurface } from "@erp/contracts";
